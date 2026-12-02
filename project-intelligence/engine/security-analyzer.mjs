export function analyzeSecurity({ securitySignals, previousFindings = [] }) {
  const nowIso = new Date().toISOString();
  const c = securitySignals.checks;
  const prevById = new Map((previousFindings || []).map((f) => [f.id, f]));

  const ruleChecks = [
    {
      id: 'SEC-CRIT-01',
      severity: 'CRITICAL',
      triggered: c.openFirestoreRules || !c.hasFirebaseAuthUsage,
      description: 'World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication.',
      evidence: `openFirestoreRules=${c.openFirestoreRules}, hasFirebaseAuthUsage=${c.hasFirebaseAuthUsage}`,
      affectedFiles: ['firestore.rules', 'src/services/firestore.js'],
      recommendedRemediation: 'Enable Firebase Authentication and restrict firestore.rules to allowlisted authenticated couple UIDs + schema rules.',
      verificationEvidence: c.openFirestoreRules ? 'Detected `allow read, write: if true` in firestore.rules' : 'Verified scoped rules & auth checks present'
    },
    {
      id: 'SEC-CRIT-02',
      severity: 'CRITICAL',
      triggered: c.hasStaticLockSalt || c.hasDefaultPinFallback,
      description: 'Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225").',
      evidence: `hasStaticLockSalt=${c.hasStaticLockSalt}, hasDefaultPinFallback=${c.hasDefaultPinFallback}`,
      affectedFiles: ['src/utils/appLock.js', 'src/services/firestore.js'],
      recommendedRemediation: 'Remove hardcoded DEFAULT_PIN, derive PIN hashes with random per-user salt + PBKDF2 (>=100k rounds), and bind session locks to Auth.',
      verificationEvidence: 'Detected LOCK_SALT and DEFAULT_PIN exports in src/utils/appLock.js'
    },
    {
      id: 'SEC-HIGH-01',
      severity: 'HIGH',
      triggered: c.unencryptedAndroidPrefs || c.apiKeyInAndroidQuery,
      description: 'Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings.',
      evidence: `unencryptedAndroidPrefs=${c.unencryptedAndroidPrefs}, apiKeyInAndroidQuery=${c.apiKeyInAndroidQuery}`,
      affectedFiles: ['android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java', 'android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java'],
      recommendedRemediation: 'Replace REST polling + SharedPreferences key storage with FCM push notifications or EncryptedSharedPreferences + X-Goog-Api-Key headers.',
      verificationEvidence: 'Inspected getSharedPreferences & REST URL format string in Android Java source'
    },
    {
      id: 'SEC-HIGH-02',
      severity: 'HIGH',
      triggered: c.cloudinaryUnsignedPreset || c.cloudinaryDeleteOrphan,
      description: 'Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN.',
      evidence: `cloudinaryUnsignedPreset=${c.cloudinaryUnsignedPreset}, cloudinaryDeleteOrphan=${c.cloudinaryDeleteOrphan}`,
      affectedFiles: ['src/services/cloudinary.js', 'src/App.jsx'],
      recommendedRemediation: 'Proxy image upload signing and deletion through authenticated serverless endpoints checking Firebase ID tokens.',
      verificationEvidence: 'Inspected upload_preset in cloudinary.js and deleteFirestorePortrait in src/App.jsx'
    },
    {
      id: 'SEC-HIGH-03',
      severity: 'HIGH',
      triggered: c.mathRandomPairingCode,
      description: 'Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits.',
      evidence: `mathRandomPairingCode=${c.mathRandomPairingCode}`,
      affectedFiles: ['src/services/firestore.js', 'src/components/IdentityPickerModal.jsx'],
      recommendedRemediation: 'Use crypto.getRandomValues(), add 15-minute TTL, and enforce atomic single-use pairing via server transaction.',
      verificationEvidence: 'Verified Math.random() inside generateSecretCode in firestore.js'
    },
    {
      id: 'SEC-HIGH-04',
      severity: 'HIGH',
      unverified: securitySignals.npmAudit?.status !== 'checked',
      triggered: (securitySignals.npmAudit?.vulnerabilities?.high || 0) > 0 || (securitySignals.npmAudit?.vulnerabilities?.critical || 0) > 0,
      description: `npm audit reports ${securitySignals.npmAudit?.vulnerabilities?.high || 0} high and ${securitySignals.npmAudit?.vulnerabilities?.critical || 0} critical dependency vulnerabilities.`,
      evidence: `packages=${(securitySignals.npmAudit?.packages || []).map((p) => `${p.name}(${p.severity})`).join(', ') || 'none'}`,
      affectedFiles: ['package.json', 'package-lock.json'],
      recommendedRemediation: 'Upgrade firebase / @capacitor/cli transitive trees cleanly (`@grpc/grpc-js`, `tar`) and re-run npm audit.',
      verificationEvidence: `Executed npm audit --json (status: ${securitySignals.npmAudit?.status})`
    },
    {
      id: 'SEC-MED-01',
      severity: 'MEDIUM',
      triggered: c.deviceCredentialBiometricFallback,
      description: 'Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation.',
      evidence: `deviceCredentialBiometricFallback=${c.deviceCredentialBiometricFallback}`,
      affectedFiles: ['android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java'],
      recommendedRemediation: 'Restrict BiometricPrompt authenticators to BIOMETRIC_STRONG | BIOMETRIC_WEAK with negative app PIN fallback if isolation from device lockscreen is desired.',
      verificationEvidence: 'Found DEVICE_CREDENTIAL flag in AppPermissionsPlugin.java'
    },
    {
      id: 'SEC-MED-02',
      severity: 'MEDIUM',
      triggered: c.personalMediaInPublic,
      description: 'Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication.',
      evidence: `personalPublicMedia=${c.personalPublicMedia}`,
      affectedFiles: ['public/', 'src/data/portraits.js'],
      recommendedRemediation: 'Move personal portraits behind authenticated cloud storage prior to any public deployment or Play Store release.',
      verificationEvidence: 'Scanned public/ directory for non-icon static portrait JPEGs'
    },
    {
      id: 'SEC-MED-03',
      severity: 'MEDIUM',
      triggered: !c.hasCspHeader || !c.hasHstsHeader,
      description: 'Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers.',
      evidence: `hasCspHeader=${c.hasCspHeader}, hasHstsHeader=${c.hasHstsHeader}`,
      affectedFiles: ['vercel.json'],
      recommendedRemediation: 'Add strict Content-Security-Policy and Strict-Transport-Security headers in vercel.json.',
      verificationEvidence: 'Parsed headers array inside vercel.json'
    },
    {
      id: 'SEC-HIGH-05',
      severity: 'HIGH',
      triggered: c.dangerousDomHits.length > 0 || c.exposedSecretHits.length > 0,
      description: 'Unsafe DOM sink (innerHTML/eval) or plaintext hardcoded secret literal detected inside source files.',
      evidence: `dangerousDomHits=${c.dangerousDomHits.length}, exposedSecretHits=${c.exposedSecretHits.length}`,
      affectedFiles: [...new Set([...c.dangerousDomHits, ...c.exposedSecretHits])],
      recommendedRemediation: 'Eliminate raw HTML sinks and extract all hardcoded keys into secure env vars.',
      verificationEvidence: 'Regex scan across all src/ modules completed cleanly'
    }
  ];

  const findings = [];
  for (const chk of ruleChecks) {
    const prev = prevById.get(chk.id);
    let status = 'FIXED';
    if (chk.unverified) {
      if (!prev) continue;
      status = prev.status;
    } else if (chk.triggered) {
      if (prev?.status === 'FIXED') status = 'REOPENED';
      else if (prev?.status === 'IN_PROGRESS' || prev?.status === 'ACCEPTED_RISK') status = prev.status;
      else status = 'OPEN';
    } else if (!prev) {
      continue;
    }

    findings.push({
      id: chk.id,
      severity: chk.severity,
      description: chk.unverified && prev ? prev.description : chk.description,
      evidence: chk.unverified && prev ? prev.evidence : chk.evidence,
      affectedFiles: chk.affectedFiles,
      firstDetected: prev?.firstDetected || nowIso,
      lastDetected: chk.triggered ? nowIso : (prev?.lastDetected || nowIso),
      status,
      recommendedRemediation: chk.recommendedRemediation,
      verificationEvidence: chk.unverified
        ? `Skipped in partial mode — preserved prior status (${status})`
        : chk.triggered
          ? chk.verificationEvidence
          : `Verified resolved at ${nowIso}: ${chk.evidence}`
    });
  }

  const activeFindings = findings.filter((f) => f.status !== 'FIXED' && f.status !== 'ACCEPTED_RISK');
  const summary = {
    critical: activeFindings.filter((f) => f.severity === 'CRITICAL').length,
    high: activeFindings.filter((f) => f.severity === 'HIGH').length,
    medium: activeFindings.filter((f) => f.severity === 'MEDIUM').length,
    low: activeFindings.filter((f) => f.severity === 'LOW').length,
    totalOpen: activeFindings.length,
    totalTracked: findings.length,
    xssAndSecretHygienePassed: !c.dangerousDomHits.length && !c.exposedSecretHits.length && c.cleartextTrafficDisabled && c.allowBackupDisabled
  };

  return {
    npmAudit: securitySignals.npmAudit,
    hygieneChecks: {
      cleartextTrafficDisabled: c.cleartextTrafficDisabled,
      allowBackupDisabled: c.allowBackupDisabled,
      noDangerousDomSinks: c.dangerousDomHits.length === 0,
      noHardcodedSecretsInSrc: c.exposedSecretHits.length === 0
    },
    summary,
    findings
  };
}
