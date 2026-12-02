import test from 'node:test';
import assert from 'node:assert/strict';
import { redactText } from '../config/audit.config.mjs';
import { validateLatestSnapshot, validateReadinessReport, validateSecurityReport } from '../schemas/validators.mjs';
import { analyzeSecurity } from '../engine/security-analyzer.mjs';
import { evaluateReadiness } from '../engine/readiness-engine.mjs';
import { compareSnapshots } from '../engine/historical-comparator.mjs';

test('redactText strips API keys and GitHub tokens cleanly', () => {
  const raw = 'key=AIzaSyDummyKeyValue12345678901234567890123 token=ghp_1234567890abcdefghij12345';
  const cleaned = redactText(raw);
  assert.equal(cleaned.includes('AIza'), false);
  assert.equal(cleaned.includes('ghp_'), false);
  assert.match(cleaned, /\[REDACTED\]/);
});

test('analyzeSecurity transitions findings from OPEN -> FIXED -> REOPENED', () => {
  const openSignals = {
    npmAudit: { status: 'checked', vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 }, packages: [] },
    checks: {
      openFirestoreRules: true,
      hasFirebaseAuthUsage: false,
      hasStaticLockSalt: false,
      hasDefaultPinFallback: false,
      cloudinaryUnsignedPreset: false,
      cloudinaryDeleteOrphan: false,
      mathRandomPairingCode: false,
      unencryptedAndroidPrefs: false,
      apiKeyInAndroidQuery: false,
      deviceCredentialBiometricFallback: false,
      hasCspHeader: true,
      hasHstsHeader: true,
      cleartextTrafficDisabled: true,
      allowBackupDisabled: true,
      personalMediaInPublic: false,
      dangerousDomHits: [],
      exposedSecretHits: []
    }
  };

  const pass1 = analyzeSecurity({ securitySignals: openSignals, previousFindings: [] });
  validateSecurityReport(pass1);
  assert.equal(pass1.findings[0].id, 'SEC-CRIT-01');
  assert.equal(pass1.findings[0].status, 'OPEN');

  const resolvedSignals = {
    ...openSignals,
    checks: { ...openSignals.checks, openFirestoreRules: false, hasFirebaseAuthUsage: true }
  };
  const pass2 = analyzeSecurity({ securitySignals: resolvedSignals, previousFindings: pass1.findings });
  assert.equal(pass2.findings[0].status, 'FIXED');

  const reopenedSignals = {
    ...openSignals,
    checks: { ...openSignals.checks, openFirestoreRules: true, hasFirebaseAuthUsage: false }
  };
  const pass3 = analyzeSecurity({ securitySignals: reopenedSignals, previousFindings: pass2.findings });
  assert.equal(pass3.findings[0].status, 'REOPENED');

  const skippedAudit = analyzeSecurity({
    securitySignals: {
      npmAudit: { status: 'skipped', vulnerabilities: { high: 0, critical: 0 }, packages: [] },
      checks: { ...openSignals.checks, openFirestoreRules: false, hasFirebaseAuthUsage: true }
    },
    previousFindings: [{ id: 'SEC-HIGH-04', status: 'OPEN', severity: 'HIGH', firstDetected: '2026-12-01T00:00:00Z' }]
  });
  const sec04 = skippedAudit.findings.find((f) => f.id === 'SEC-HIGH-04');
  assert.equal(sec04.status, 'OPEN');
});

test('evaluateReadiness never counts UNKNOWN checks as PASS', () => {
  const res = evaluateReadiness({
    security: { findings: [{ id: 'SEC-CRIT-01', status: 'OPEN' }] },
    testing: { hasAppUnitTests: false, androidInstrumentedTest: { packageMismatch: true } },
    build: { status: 'skipped', durationMs: 0, assetCount: 0, android: { versionCode: 8, targetSdk: 36 } },
    dependencies: { auditStatus: 'skipped', vulnerabilities: { high: 0, critical: 0 }, unusedRuntimeDependencies: [] },
    deployment: { vercel: { configured: true }, ciCd: { hasWorkflows: false } },
    performance: { totalBundleKb: 1000, bottlenecks: [] },
    firebase: { rules: [{ collection: 'portraits', rule: 'allow read, write: if true' }] }
  });
  validateReadinessReport(res);
  assert.ok(res.checksVerifiedPct < 100, 'Skipped/unknown checks must reduce checksVerifiedPct');
  assert.ok(res.verifiedScorePct < 50, 'Critical failures & unknown checks must cap readiness score');
});

test('compareSnapshots calculates code, readiness, and finding deltas accurately', () => {
  const prev = {
    snapshotId: 'S1',
    git: { shortCommit: 'aaa1111' },
    metrics: { code: { totalLinesOfCode: 1000, totalSourceFiles: 10 }, build: { durationMs: 500, bundleSizeKb: 100 } },
    readiness: { verifiedScorePct: 20 },
    security: { findings: [{ id: 'SEC-CRIT-01', status: 'OPEN' }] },
    features: [{ id: 'F-01', name: 'A', completionStatus: 'Implemented' }],
    dependencies: { inventory: [{ kind: 'runtime', name: 'react', version: '19.3.1' }] }
  };
  const curr = {
    snapshotId: 'S2',
    git: { shortCommit: 'bbb2222' },
    metrics: { code: { totalLinesOfCode: 1250, totalSourceFiles: 12 }, build: { durationMs: 450, bundleSizeKb: 120 } },
    readiness: { verifiedScorePct: 35 },
    security: { findings: [{ id: 'SEC-CRIT-01', status: 'FIXED' }, { id: 'SEC-MED-03', status: 'OPEN' }] },
    features: [{ id: 'F-01', name: 'A', completionStatus: 'Implemented' }, { id: 'F-24', name: 'B', completionStatus: 'Planned' }],
    dependencies: { inventory: [{ kind: 'runtime', name: 'react', version: '19.3.2' }] }
  };

  const diff = compareSnapshots(curr, prev);
  assert.equal(diff.codeDeltaLines, 250);
  assert.equal(diff.codeDeltaFiles, 2);
  assert.equal(diff.readinessScoreDelta, 15);
  assert.deepEqual(diff.resolvedIssues, ['SEC-CRIT-01']);
  assert.deepEqual(diff.newIssues, ['SEC-MED-03']);
  assert.deepEqual(diff.newFeatures, ['F-24']);
  assert.equal(diff.changedDependencies[0].change, 'updated');
});

test('validateLatestSnapshot validates minimal compliant shape', () => {
  const valid = validateLatestSnapshot({
    snapshotId: '2026-12-02T000000Z',
    generatedAt: '2026-12-02T00:00:00.000Z',
    git: { commit: 'abc1234' },
    features: [{ id: 'F-01', name: 'Demo', completionStatus: 'Implemented', frontendPaths: [], backendPaths: [] }],
    security: { findings: [] },
    readiness: {
      verifiedScorePct: 0,
      checksVerifiedPct: 0,
      checks: Array.from({ length: 13 }, (_, i) => ({ id: `c${i}`, weight: 1, status: 'UNKNOWN' }))
    },
    metrics: {
      code: { totalSourceFiles: 1 },
      build: { status: 'success' },
      testing: { totalTests: 0 },
      security: { totalFindings: 0 }
    }
  });
  assert.equal(valid, true);
});
