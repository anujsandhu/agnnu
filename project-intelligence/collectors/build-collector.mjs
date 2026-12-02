import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

const execFileAsync = promisify(execFile);

export async function collectBuildInfo({ runBuild = true } = {}) {
  const pkg = JSON.parse(await fs.readFile(resolve(PATHS.repoRoot, 'package.json'), 'utf8'));
  const gradleRaw = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/build.gradle'), 'utf8').catch(() => '');
  const varsRaw = await fs.readFile(resolve(PATHS.repoRoot, 'android/variables.gradle'), 'utf8').catch(() => '');
  const capRaw = JSON.parse(await fs.readFile(resolve(PATHS.repoRoot, 'capacitor.config.json'), 'utf8').catch(() => '{}'));
  const versionJson = JSON.parse(await fs.readFile(resolve(PATHS.repoRoot, 'public/version.json'), 'utf8').catch(() => '{}'));

  const androidMeta = {
    namespace: gradleRaw.match(/namespace\s*=\s*["']([^"']+)["']/)?.[1] || 'unknown',
    applicationId: gradleRaw.match(/applicationId\s+["']([^"']+)["']/)?.[1] || 'unknown',
    versionCode: Number(gradleRaw.match(/versionCode\s+(\d+)/)?.[1] || 0),
    versionName: gradleRaw.match(/versionName\s+["']([^"']+)["']/)?.[1] || pkg.version,
    minSdkVersion: Number(varsRaw.match(/minSdkVersion\s*=\s*(\d+)/)?.[1] || 0),
    targetSdkVersion: Number(varsRaw.match(/targetSdkVersion\s*=\s*(\d+)/)?.[1] || 0),
    compileSdkVersion: Number(varsRaw.match(/compileSdkVersion\s*=\s*(\d+)/)?.[1] || 0),
    minifyEnabled: /minifyEnabled\s+true/.test(gradleRaw),
    shrinkResources: /shrinkResources\s+true/.test(gradleRaw)
  };

  let buildResult = {
    executed: false,
    status: 'skipped',
    durationMs: 0,
    warnings: [],
    errors: []
  };

  if (runBuild) {
    const t0 = Date.now();
    try {
      const { stdout, stderr } = await execFileAsync('npm', ['run', 'build'], {
        cwd: PATHS.repoRoot,
        timeout: 90000,
        maxBuffer: 4 * 1024 * 1024
      });
      const combined = `${stdout}\n${stderr}`;
      const warnings = [];
      if (/larger than 500 kB/i.test(combined)) {
        warnings.push('Bundle chunk exceeds 500 kB minified warning threshold (vendor-firebase)');
      }
      buildResult = {
        executed: true,
        status: 'success',
        durationMs: Date.now() - t0,
        warnings,
        errors: []
      };
    } catch (err) {
      buildResult = {
        executed: true,
        status: 'failed',
        durationMs: Date.now() - t0,
        warnings: [],
        errors: [(err?.stderr || err?.message || 'Build failed').slice(-800)]
      };
    }
  }

  // Inspect generated dist/assets bundles
  const assetsDir = resolve(PATHS.repoRoot, 'dist/assets');
  const distAssets = [];
  let totalBundleBytes = 0;
  try {
    const entries = await fs.readdir(assetsDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const st = await fs.stat(join(assetsDir, ent.name));
      totalBundleBytes += st.size;
      distAssets.push({ name: ent.name, bytes: st.size, kb: Number((st.size / 1024).toFixed(2)) });
    }
    distAssets.sort((a, b) => b.bytes - a.bytes);
  } catch {
    // dist not built yet
  }

  // Inspect release directory artifacts
  const releaseDir = resolve(PATHS.repoRoot, 'release');
  const releaseArtifacts = [];
  try {
    const entries = await fs.readdir(releaseDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const st = await fs.stat(join(releaseDir, ent.name));
      releaseArtifacts.push({
        name: ent.name,
        bytes: st.size,
        mb: Number((st.size / (1024 * 1024)).toFixed(2)),
        mtimeIso: new Date(st.mtimeMs).toISOString()
      });
    }
  } catch {
    // release dir optional
  }

  return {
    ...buildResult,
    totalBundleBytes,
    totalBundleKb: Number((totalBundleBytes / 1024).toFixed(2)),
    assetCount: distAssets.length,
    largestChunks: distAssets.slice(0, 8),
    androidMeta,
    capacitorConfig: {
      appId: capRaw.appId || 'unknown',
      appName: capRaw.appName || 'unknown',
      androidScheme: capRaw.server?.androidScheme || 'unknown',
      allowMixedContent: Boolean(capRaw.android?.allowMixedContent)
    },
    versionManifest: versionJson,
    releaseArtifacts
  };
}
