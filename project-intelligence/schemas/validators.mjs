const READINESS_STATUSES = new Set(['PASS', 'FAIL', 'PARTIAL', 'UNKNOWN', 'NOT_APPLICABLE']);
const FINDING_SEVERITIES = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']);
const FINDING_STATUSES = new Set(['OPEN', 'IN_PROGRESS', 'FIXED', 'REOPENED', 'ACCEPTED_RISK']);
const FEATURE_STATUSES = new Set([
  'Implemented',
  'Implemented but unverified',
  'Partially implemented',
  'UI-only',
  'Planned',
  'Broken',
  'Deprecated'
]);

function assert(cond, msg) {
  if (!cond) throw new Error(`Schema validation error: ${msg}`);
}

export function validateFeaturesReport(features) {
  assert(Array.isArray(features), 'features must be an array');
  for (const f of features) {
    assert(typeof f.id === 'string' && f.id.length > 0, `Invalid feature id`);
    assert(typeof f.name === 'string' && f.name.length > 0, `Feature ${f.id} missing name`);
    assert(FEATURE_STATUSES.has(f.completionStatus), `Feature ${f.id} invalid completionStatus: ${f.completionStatus}`);
    assert(Array.isArray(f.frontendPaths) && Array.isArray(f.backendPaths), `Feature ${f.id} paths invalid`);
  }
  return true;
}

export function validateSecurityReport(sec) {
  assert(sec && typeof sec === 'object', 'security report must be an object');
  assert(Array.isArray(sec.findings), 'security.findings must be an array');
  for (const item of sec.findings) {
    assert(typeof item.id === 'string' && item.id.length > 0, 'Finding missing id');
    assert(FINDING_SEVERITIES.has(item.severity), `Finding ${item.id} invalid severity: ${item.severity}`);
    assert(FINDING_STATUSES.has(item.status), `Finding ${item.id} invalid status: ${item.status}`);
    assert(typeof item.description === 'string' && item.description.length > 0, `Finding ${item.id} missing description`);
  }
  return true;
}

export function validateReadinessReport(r) {
  assert(r && typeof r === 'object', 'readiness must be an object');
  assert(typeof r.verifiedScorePct === 'number', 'readiness.verifiedScorePct must be number');
  assert(typeof r.checksVerifiedPct === 'number', 'readiness.checksVerifiedPct must be number');
  assert(Array.isArray(r.checks) && r.checks.length === 13, 'readiness.checks must have 13 evaluations');
  for (const c of r.checks) {
    assert(typeof c.id === 'string' && typeof c.weight === 'number', `Invalid readiness check ${c?.id}`);
    assert(READINESS_STATUSES.has(c.status), `Check ${c.id} invalid status: ${c.status}`);
  }
  return true;
}

export function validateMetricsReport(m) {
  assert(m && typeof m === 'object', 'metrics must be an object');
  assert(m.code && typeof m.code.totalSourceFiles === 'number', 'metrics.code.totalSourceFiles missing');
  assert(m.build && typeof m.build.status === 'string', 'metrics.build.status missing');
  assert(m.testing && typeof m.testing.totalTests === 'number', 'metrics.testing.totalTests missing');
  assert(m.security && typeof m.security.totalFindings === 'number', 'metrics.security.totalFindings missing');
  return true;
}

export function validateLatestSnapshot(snap) {
  assert(snap && typeof snap === 'object', 'latest snapshot must be object');
  assert(typeof snap.snapshotId === 'string', 'latest.snapshotId missing');
  assert(typeof snap.generatedAt === 'string', 'latest.generatedAt missing');
  assert(snap.git && typeof snap.git.commit === 'string', 'latest.git.commit missing');
  validateFeaturesReport(snap.features);
  validateSecurityReport(snap.security);
  validateReadinessReport(snap.readiness);
  validateMetricsReport(snap.metrics);
  return true;
}
