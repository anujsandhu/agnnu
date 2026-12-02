import { READINESS_WEIGHTS } from '../config/audit.config.mjs';

export function evaluateReadiness({ security, testing, build, dependencies, deployment, performance, firebase }) {
  const now = new Date().toISOString();
  const cMap = new Map(security.findings.map((f) => [f.id, f]));
  const hasOpen = (id) => {
    const f = cMap.get(id);
    return f && (f.status === 'OPEN' || f.status === 'REOPENED' || f.status === 'IN_PROGRESS');
  };

  const checks = [
    {
      id: 'authentication',
      name: 'Authentication',
      weight: READINESS_WEIGHTS.authentication,
      status: hasOpen('SEC-CRIT-01') || hasOpen('SEC-CRIT-02') ? 'FAIL' : 'PASS',
      verificationMethod: 'Static inspection of firestore.js, appLock.js, & IdentityPickerModal.jsx',
      evidence: 'No Firebase Auth or JWT; mutable localStorage identity & weak static-salt 4-digit PIN',
      lastChecked: now
    },
    {
      id: 'authorization',
      name: 'Authorization & Isolation',
      weight: READINESS_WEIGHTS.authorization,
      status: hasOpen('SEC-CRIT-01') || hasOpen('SEC-HIGH-03') ? 'FAIL' : 'PASS',
      verificationMethod: 'Static inspection of firestore.rules & pairing flows',
      evidence: 'All endpoints operate without role enforcement on single global couple doc',
      lastChecked: now
    },
    {
      id: 'databaseSecurity',
      name: 'Database Security Rules',
      weight: READINESS_WEIGHTS.databaseSecurity,
      status: firebase.rules.some((r) => r.rule.includes('true')) ? 'FAIL' : 'PARTIAL',
      verificationMethod: 'Parsed local firestore.rules (live Console rules UNKNOWN)',
      evidence: `Parsed ${firebase.rules.length} open match blocks ('allow read, write: if true')`,
      lastChecked: now
    },
    {
      id: 'apiSecurity',
      name: 'API & Header Security',
      weight: READINESS_WEIGHTS.apiSecurity,
      status: hasOpen('SEC-HIGH-01') || hasOpen('SEC-MED-03') ? 'PARTIAL' : 'PASS',
      verificationMethod: 'Static inspection of vercel.json & PartnerSyncService.java',
      evidence: 'Basic headers configured in vercel.json; CSP/HSTS missing & Android REST passes apiKey in URL query',
      lastChecked: now
    },
    {
      id: 'mediaSecurity',
      name: 'Media Upload & Asset Security',
      weight: READINESS_WEIGHTS.mediaSecurity,
      status: hasOpen('SEC-HIGH-02') || hasOpen('SEC-MED-02') ? 'FAIL' : 'PASS',
      verificationMethod: 'Inspection of cloudinary.js, public/, & AlbumView delete handler',
      evidence: 'Unsigned Cloudinary upload preset, orphaned CDN deletions, & static couple JPEGs in public/',
      lastChecked: now
    },
    {
      id: 'automatedTesting',
      name: 'Automated Testing & Linting',
      weight: READINESS_WEIGHTS.automatedTesting,
      status: testing.hasAppUnitTests ? 'PARTIAL' : 'FAIL',
      verificationMethod: 'Executed test-collector & parsed package.json + Gradle test suites',
      evidence: `0 JS app tests; Android instrumented test fails package match (${testing.androidInstrumentedTest?.packageMismatch})`,
      lastChecked: now
    },
    {
      id: 'buildStability',
      name: 'Build & Release Packaging',
      weight: READINESS_WEIGHTS.buildStability,
      status: build.status === 'success' ? 'PASS' : build.status === 'skipped' ? 'UNKNOWN' : 'FAIL',
      verificationMethod: 'Executed npm run build & checked Vite output + release artifacts',
      evidence: build.status === 'success' ? `Vite build succeeded in ${build.durationMs}ms (${build.assetCount} assets)` : `Build status: ${build.status}`,
      lastChecked: now
    },
    {
      id: 'dependencyHealth',
      name: 'Dependency Health (npm audit)',
      weight: READINESS_WEIGHTS.dependencyHealth,
      status: dependencies.auditStatus === 'unavailable' || dependencies.auditStatus === 'skipped'
        ? 'UNKNOWN'
        : (dependencies.vulnerabilities?.high || 0) + (dependencies.vulnerabilities?.critical || 0) > 0
          ? 'FAIL'
          : dependencies.unusedRuntimeDependencies?.length > 0
            ? 'PARTIAL'
            : 'PASS',
      verificationMethod: `npm audit --json (${dependencies.auditStatus}) + AST/regex import scan`,
      evidence: `${dependencies.vulnerabilities?.high || 0} high CVEs; unused deps: ${dependencies.unusedRuntimeDependencies?.join(', ') || 'none'}`,
      lastChecked: now
    },
    {
      id: 'androidReliability',
      name: 'Android Native Reliability',
      weight: READINESS_WEIGHTS.androidReliability,
      status: build.android?.targetSdk >= 35 ? 'PARTIAL' : 'UNKNOWN',
      verificationMethod: 'Inspected AndroidManifest.xml, gradle configs, R8 flags (hardware execution UNKNOWN)',
      evidence: `versionCode ${build.android?.versionCode}, targetSdk ${build.android?.targetSdk}, foreground service polling vs FCM`,
      lastChecked: now
    },
    {
      id: 'performance',
      name: 'Performance & Bundle Hygiene',
      weight: READINESS_WEIGHTS.performance,
      status: performance.bottlenecks.length === 0 ? 'PASS' : 'PARTIAL',
      verificationMethod: 'Analyzed dist/assets chunk sizes & imageCache lifecycle',
      evidence: `${performance.totalBundleKb} kB total bundle; ${performance.bottlenecks.length} bottlenecks flagged`,
      lastChecked: now
    },
    {
      id: 'monitoring',
      name: 'Logging, Crash & Telemetry',
      weight: READINESS_WEIGHTS.monitoring,
      status: 'FAIL',
      verificationMethod: 'Searched repository for Crashlytics, Sentry, & analytics SDKs',
      evidence: 'Zero automated crash reporting or production telemetry integrated',
      lastChecked: now
    },
    {
      id: 'backupAndRecovery',
      name: 'Database Backups & Recovery',
      weight: READINESS_WEIGHTS.backupAndRecovery,
      status: 'UNKNOWN',
      verificationMethod: 'Repository inspection (external GCP Firestore scheduled export policy cannot be verified offline)',
      evidence: 'No backup/export scripts in repository; GCP Console backup policy unverified',
      lastChecked: now
    },
    {
      id: 'deploymentConfiguration',
      name: 'Deployment & CI/CD Configuration',
      weight: READINESS_WEIGHTS.deploymentConfiguration,
      status: deployment.ciCd?.hasWorkflows && deployment.vercel?.configured ? 'PARTIAL' : 'FAIL',
      verificationMethod: 'Inspected vercel.json & .github/workflows/',
      evidence: `vercel.json=${deployment.vercel?.configured}, ciWorkflows=${deployment.ciCd?.workflowFiles?.join(', ') || 'none'}`,
      lastChecked: now
    }
  ];

  let totalWeight = 0;
  let earnedWeight = 0;
  let verifiedWeight = 0;

  for (const ch of checks) {
    if (ch.status === 'NOT_APPLICABLE') continue;
    totalWeight += ch.weight;
    if (ch.status !== 'UNKNOWN') verifiedWeight += ch.weight;
    if (ch.status === 'PASS') earnedWeight += ch.weight;
    else if (ch.status === 'PARTIAL') earnedWeight += ch.weight * 0.5;
  }

  const verifiedScorePct = totalWeight > 0 ? Number(((earnedWeight / totalWeight) * 100).toFixed(1)) : 0;
  const checksVerifiedPct = totalWeight > 0 ? Number(((verifiedWeight / totalWeight) * 100).toFixed(1)) : 0;

  return {
    verifiedScorePct,
    checksVerifiedPct,
    verdict: verifiedScorePct >= 80
      ? 'Production Ready'
      : verifiedScorePct >= 50
        ? 'Conditional Beta'
        : 'Not Production Ready (Single-Couple Prototype)',
    summary: {
      pass: checks.filter((c) => c.status === 'PASS').length,
      partial: checks.filter((c) => c.status === 'PARTIAL').length,
      fail: checks.filter((c) => c.status === 'FAIL').length,
      unknown: checks.filter((c) => c.status === 'UNKNOWN').length
    },
    checks
  };
}
