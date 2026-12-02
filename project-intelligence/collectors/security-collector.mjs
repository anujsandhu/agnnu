import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { PATHS, SECRET_VALUE_REGEXES } from '../config/audit.config.mjs';

const execFileAsync = promisify(execFile);

export async function collectSecuritySignals({ filesystem, runAudit = true } = {}) {
  // 1. npm audit
  let npmAudit = {
    executed: false,
    status: 'skipped',
    vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 },
    packages: []
  };

  if (runAudit) {
    try {
      const { stdout } = await execFileAsync('npm', ['audit', '--json'], {
        cwd: PATHS.repoRoot,
        timeout: 20000,
        maxBuffer: 8 * 1024 * 1024
      });
      const parsed = JSON.parse(stdout || '{}');
      npmAudit = {
        executed: true,
        status: 'checked',
        vulnerabilities: parsed.metadata?.vulnerabilities || npmAudit.vulnerabilities,
        packages: Object.entries(parsed.vulnerabilities || {}).map(([name, info]) => ({
          name,
          severity: info.severity
        }))
      };
    } catch (err) {
      if (err?.stdout) {
        try {
          const parsed = JSON.parse(err.stdout);
          npmAudit = {
            executed: true,
            status: 'checked',
            vulnerabilities: parsed.metadata?.vulnerabilities || npmAudit.vulnerabilities,
            packages: Object.entries(parsed.vulnerabilities || {}).map(([name, info]) => ({
              name,
              severity: info.severity
            }))
          };
        } catch {
          npmAudit = { ...npmAudit, executed: true, status: 'unavailable' };
        }
      } else {
        npmAudit = { ...npmAudit, executed: true, status: 'unavailable' };
      }
    }
  }

  // 2. Inspect rules, headers, manifest, & source patterns without exposing secrets
  const firestoreRules = await fs.readFile(resolve(PATHS.repoRoot, 'firestore.rules'), 'utf8').catch(() => '');
  const appLockJs = await fs.readFile(resolve(PATHS.repoRoot, 'src/utils/appLock.js'), 'utf8').catch(() => '');
  const cloudinaryJs = await fs.readFile(resolve(PATHS.repoRoot, 'src/services/cloudinary.js'), 'utf8').catch(() => '');
  const firestoreJs = await fs.readFile(resolve(PATHS.repoRoot, 'src/services/firestore.js'), 'utf8').catch(() => '');
  const authJs = await fs.readFile(resolve(PATHS.repoRoot, 'src/services/auth.js'), 'utf8').catch(() => '');
  const appJsx = await fs.readFile(resolve(PATHS.repoRoot, 'src/App.jsx'), 'utf8').catch(() => '');
  const vercelJson = await fs.readFile(resolve(PATHS.repoRoot, 'vercel.json'), 'utf8').catch(() => '');
  const manifestXml = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/src/main/AndroidManifest.xml'), 'utf8').catch(() => '');
  const pluginJava = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java'), 'utf8').catch(() => '');
  const syncJava = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java'), 'utf8').catch(() => '');

  const dangerousDomHits = [];
  const exposedSecretHits = [];
  for (const mod of filesystem?.modules || []) {
    if (!mod.path.startsWith('src/')) continue;
    const raw = await fs.readFile(resolve(PATHS.repoRoot, mod.path), 'utf8').catch(() => '');
    if (/dangerouslySetInnerHTML|\beval\s*\(|new Function\s*\(|\.innerHTML\s*=/.test(raw)) {
      dangerousDomHits.push(mod.path);
    }
    for (const re of SECRET_VALUE_REGEXES) {
      re.lastIndex = 0;
      if (re.test(raw)) {
        exposedSecretHits.push(mod.path);
      }
    }
  }

  return {
    npmAudit,
    checks: {
      openFirestoreRules: /allow\s+read,\s*write\s*:\s*if\s+true\s*;/.test(firestoreRules),
      hasFirebaseAuthUsage: /firebase\/auth|getAuth|signInWith|signInAnonymously/.test(firestoreJs + authJs + appJsx),
      hasStaticLockSalt: /const\s+LOCK_SALT\s*=/.test(appLockJs),
      hasDefaultPinFallback: /export\s+const\s+DEFAULT_PIN\s*=/.test(appLockJs),
      cloudinaryUnsignedPreset: /upload_preset/.test(cloudinaryJs) && !/cloudinary\/destroy|signature/.test(cloudinaryJs),
      cloudinaryDeleteOrphan: /deleteFirestorePortrait/.test(appJsx) && !/destroyCloudinary|api\/media/.test(appJsx),
      mathRandomPairingCode: /Math\.random\(\)/.test(firestoreJs.slice(firestoreJs.indexOf('generateSecretCode'), firestoreJs.indexOf('generateSecretCode') + 350)),
      unencryptedAndroidPrefs: /getSharedPreferences\(/.test(pluginJava + syncJava) && !/EncryptedSharedPreferences/.test(pluginJava + syncJava),
      apiKeyInAndroidQuery: /\?[^\n]*key=%s/.test(syncJava),
      deviceCredentialBiometricFallback: /DEVICE_CREDENTIAL/.test(pluginJava),
      hasCspHeader: /Content-Security-Policy/i.test(vercelJson),
      hasHstsHeader: /Strict-Transport-Security/i.test(vercelJson),
      cleartextTrafficDisabled: /android:usesCleartextTraffic="false"/.test(manifestXml),
      allowBackupDisabled: /android:allowBackup="false"/.test(manifestXml),
      personalMediaInPublic: (filesystem?.personalPublicMedia?.length || 0) > 0,
      dangerousDomHits,
      exposedSecretHits
    }
  };
}
