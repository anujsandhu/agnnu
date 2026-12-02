import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS, redactText } from '../config/audit.config.mjs';

async function writeJson(dir, filename, payload) {
  await fs.mkdir(dir, { recursive: true });
  const serialized = redactText(JSON.stringify(payload, null, 2) + '\n');
  await fs.writeFile(resolve(dir, filename), serialized, 'utf8');
}

async function writeMd(filename, body) {
  await fs.mkdir(PATHS.docsAudit, { recursive: true });
  await fs.writeFile(resolve(PATHS.docsAudit, filename), redactText(body.trimEnd() + '\n'), 'utf8');
}

function buildFeatureMd(snap) {
  const counts = {};
  for (const f of snap.features) {
    counts[f.completionStatus] = (counts[f.completionStatus] || 0) + 1;
  }
  const rows = snap.features
    .map(
      (f) =>
        `| ${f.id} | ${f.name} | **${f.completionStatus}** | ${f.testCoverage} | ${f.changedSincePrevious ? 'Modified' : 'Unchanged'} | \`${[...f.frontendPaths, ...f.backendPaths].slice(0, 2).join('`, `')}\` |`
    )
    .join('\n');

  const details = snap.features
    .map(
      (f) => `### ${f.id}: ${f.name}
- **Status:** ${f.completionStatus} | **Verification:** ${f.verificationStatus}
- **Last Modified:** ${f.lastModified || 'n/a'} | **Touched Since Prior Audit:** ${f.changedSincePrevious ? 'Yes' : 'No'}
- **Frontend:** ${f.frontendPaths.length ? f.frontendPaths.map((p) => `\`${p}\``).join(', ') : 'None'}
- **Backend / Native:** ${f.backendPaths.length ? f.backendPaths.map((p) => `\`${p}\``).join(', ') : 'None'}
- **Database Dependencies:** ${f.databaseDependencies.length ? f.databaseDependencies.join(', ') : 'None'}
- **Known Issues:** ${f.knownIssues.length ? f.knownIssues.join('; ') : 'None recorded'}
`
    )
    .join('\n');

  return `# Complete Feature Inventory (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Snapshot:** \`${snap.snapshotId}\` | **Git:** \`${snap.git.branch}@${snap.git.shortCommit}\`

## Status Distribution

${Object.entries(counts)
  .map(([k, v]) => `- **${k}:** ${v}`)
  .join('\n')}

## Feature Matrix (${snap.features.length} Features)

| ID | Feature | Status | Tests | Delta | Key Paths |
| :--- | :--- | :--- | :--- | :--- | :--- |
${rows}

---

## Verified Details

${details}
`;
}

function buildSecurityMd(snap) {
  const s = snap.security;
  const rows = s.findings
    .map(
      (f) =>
        `| ${f.id} | **${f.severity}** | **${f.status}** | ${f.description} | \`${f.affectedFiles.join('`, `')}\` |`
    )
    .join('\n');

  const details = s.findings
    .map(
      (f) => `### ${f.id} [${f.severity}] — Status: \`${f.status}\`
- **Description:** ${f.description}
- **Evidence:** \`${f.evidence}\`
- **Verification:** ${f.verificationEvidence}
- **First / Last Detected:** \`${f.firstDetected}\` → \`${f.lastDetected}\`
- **Remediation:** ${f.recommendedRemediation}
`
    )
    .join('\n');

  return `# Security Audit Report (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Snapshot:** \`${snap.snapshotId}\` | **Git:** \`${snap.git.branch}@${snap.git.shortCommit}\`
> *Static & npm audit intelligence only; live remote pentests and external Console rules remain unverified offline.*

## Summary

- **Critical Open:** ${s.summary.critical}
- **High Open:** ${s.summary.high}
- **Medium Open:** ${s.summary.medium}
- **Low Open:** ${s.summary.low}
- **npm audit:** \`${s.npmAudit.status}\` (Critical: ${s.npmAudit.vulnerabilities.critical}, High: ${s.npmAudit.vulnerabilities.high}, Moderate: ${s.npmAudit.vulnerabilities.moderate})
- **Hygiene Baselines:** Cleartext Disabled=\`${s.hygieneChecks.cleartextTrafficDisabled}\`, Backup Disabled=\`${s.hygieneChecks.allowBackupDisabled}\`, No Dangerous DOM=\`${s.hygieneChecks.noDangerousDomSinks}\`, No Hardcoded Secrets=\`${s.hygieneChecks.noHardcodedSecretsInSrc}\`

## Security Findings Registry

| ID | Severity | Status | Summary | Files |
| :--- | :---: | :---: | :--- | :--- |
${rows}

---

${details}
`;
}

function buildTestingMd(snap) {
  const t = snap.testing;
  const b = snap.build;
  return `# Testing, Build & Quality Report (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Snapshot:** \`${snap.snapshotId}\` | **Git:** \`${snap.git.branch}@${snap.git.shortCommit}\`

## Executed Verifications

| Suite / Check | Status | Duration | Notes |
| :--- | :---: | :---: | :--- |
| **Vite Production Build** | ${b.status} | ${b.durationMs}ms | ${b.assetCount} assets (${b.bundleSizeKb} kB total); Warnings: ${b.warnings.length} |
| **Intelligence Self-Tests (\`node --test\`)** | ${t.intelligenceSuite.executed ? (t.intelligenceSuite.failed === 0 ? 'PASS' : 'FAIL') : 'SKIPPED'} | ${t.intelligenceSuite.durationMs}ms | ${t.intelligenceSuite.passed}/${t.intelligenceSuite.total} passed |
| **Android \`testDebugUnitTest\`** | ${t.androidUnitTest.status} | ${t.androidUnitTest.durationMs}ms | ${t.androidUnitTest.note} |
| **Android Instrumented Test Check** | ${t.androidInstrumentedTest.packageMismatch ? 'BROKEN' : 'OK'} | — | Expected \`${t.androidInstrumentedTest.expectedPackage}\` vs \`${t.androidInstrumentedTest.actualApplicationId}\` |

## Quality Gates Inventory

- **Application JS Unit Tests Present:** \`${t.hasAppUnitTests}\` (0% functional coverage)
- **ESLint Script Present:** \`${t.hasLintScript}\`
- **TypeScript / JSDoc Typecheck Present:** \`${t.hasTypechecking}\`
- **Unused Runtime Dependencies:** ${snap.dependencies.unusedRuntimeDependencies.join(', ') || 'None'}
- **Totals Reported:** Total \`${t.totalTests}\` · Passed \`${t.passedTests}\` · Failed \`${t.failedTests}\` · Skipped \`${t.skippedTests}\`
`;
}

function buildReadinessMd(snap) {
  const r = snap.readiness;
  const rows = r.checks
    .map(
      (c) =>
        `| ${c.name} | ${c.weight}% | **${c.status}** | ${c.verificationMethod} | ${c.evidence} |`
    )
    .join('\n');

  return `# Production Readiness Scorecard (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Snapshot:** \`${snap.snapshotId}\` | **Git:** \`${snap.git.branch}@${snap.git.shortCommit}\`

- **Verified Readiness Score:** **${r.verifiedScorePct}%**
- **Checks Actually Verified:** **${r.checksVerifiedPct}%** *(UNKNOWN checks earn 0 points cleanly)*
- **Verdict:** **${r.verdict}**
- **Breakdown:** PASS \`${r.summary.pass}\` · PARTIAL \`${r.summary.partial}\` · FAIL \`${r.summary.fail}\` · UNKNOWN \`${r.summary.unknown}\`

| Check | Weight | Status | Verification Method | Observed Evidence |
| :--- | :---: | :---: | :--- | :--- |
${rows}
`;
}

function buildArchitectureMd(snap) {
  const a = snap.architecture;
  return `# System & Technical Architecture (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Git:** \`${snap.git.branch}@${snap.git.shortCommit}\`

- **Pattern:** ${a.pattern}
- **Custom Backend Server:** ${a.customBackendPresent ? 'Yes' : 'No (Direct BaaS)'}
- **Frontend Modules:** ${a.layers.frontend.components} components · ${a.layers.frontend.services} services · ${a.layers.frontend.utils} utilities · \`src/App.jsx\` (${a.layers.frontend.entryLines} LOC)
- **Android Native:** ${a.layers.androidNative.javaModules} Java classes · \`${a.layers.androidNative.applicationId}\` (SDK ${a.layers.androidNative.sdk})
- **Database:** ${a.layers.database.provider}

\`\`\`mermaid
flowchart LR
    PWA["React 19 + Vite 8 PWA / Capacitor WebView"] --> Firestore[("Cloud Firestore\n6 Collections + appSettings")]
    PWA --> Cloudinary["Cloudinary Unsigned Upload"]
    Android["AppPermissionsPlugin + PartnerSyncService (12s poll)"] --> Firestore
    Android --> Biometric["Android BiometricPrompt / LocationManager"]
\`\`\`

## Observed Architectural Risks

${a.architecturalRisks.map((r) => `- **[${r.severity}] ${r.id}** (\`${r.file}\`): ${r.detail}`).join('\n')}
`;
}

function buildDatabaseMd(snap) {
  const db = snap.database;
  return `# Database & Persistence Audit (Live Snapshot)

> **Generated:** ${snap.generatedAt}

- **Provider:** ${db.provider}

## Collections & Singleton Documents

| Path | Kind | Index | Query Bound |
| :--- | :--- | :--- | :--- |
${db.collections.map((c) => `| \`${c.name}\` | ${c.type} | ${c.indexedOn} | ${c.queryBound} |`).join('\n')}

## Firestore Rules (\`firestore.rules\`)

${db.securityRules.map((r) => `- \`/${r.collection}/{docId}\`: \`${r.rule}\``).join('\n')}

## Consistency & Scaling Risks

${db.dataConsistencyRisks.map((risk) => `- ${risk}`).join('\n')}
`;
}

function buildApiMd(snap) {
  const api = snap.api;
  return `# External APIs & Native Bridge (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Custom HTTP API Endpoints:** ${api.customServerApiEndpoints}

## External Service Integrations

| Service | Method | Endpoint Pattern | Auth Model | Status |
| :--- | :--- | :--- | :--- | :--- |
${api.externalApis.map((e) => `| ${e.name} | \`${e.method}\` | \`${e.endpoint}\` | ${e.auth} | ${e.status} |`).join('\n')}

## Android Capacitor Plugin Bridge (\`AppPermissions\`)

Methods exposed to JS runtime: ${api.capacitorNativeBridgeMethods.map((m) => `\`${m}()\``).join(', ') || 'None'}
`;
}

function buildDeploymentMd(snap) {
  const d = snap.deployment;
  return `# Infrastructure & Deployment (Live Snapshot)

> **Generated:** ${snap.generatedAt}

- **Web Hosting (\`vercel.json\`):** Configured=\`${d.vercel.configured}\` · Framework=\`${d.vercel.framework}\` · Headers=\`${d.vercel.configuredHeaders.join(', ')}\`
- **PWA Service Worker (\`public/sw.js\`):** Cache \`${d.pwa.serviceWorkerCacheName}\`
- **CI/CD Workflows (\`.github/workflows\`):** ${d.ciCd.hasWorkflows ? d.ciCd.workflowFiles.map((w) => `\`${w}\``).join(', ') : 'None configured'}
- **Android Build:** \`${d.android.packageId}\` v\`${d.android.versionName}\` (\`versionCode ${d.android.versionCode}\`, \`targetSdk ${d.android.targetSdk}\`)
- **Packaged Release Artifacts:**
${d.android.artifacts.length ? d.android.artifacts.map((a) => `  - \`${a.name}\` (${a.mb} MB)`).join('\n') : '  - None packaged in release/'}

> *Verification Boundary:* ${d.note}
`;
}

function buildDebtMd(snap) {
  const items = [
    ...snap.security.findings.filter((f) => f.status !== 'FIXED').map((f) => `- **[${f.severity}] ${f.id}:** ${f.description} (*${f.affectedFiles.join(', ')}*)`),
    ...snap.architecture.architecturalRisks.map((r) => `- **[${r.severity}] ${r.id}:** ${r.detail} (*${r.file}*)`),
    ...snap.performance.bottlenecks.map((p) => `- **[${p.severity}] ${p.id}:** ${p.detail}`),
    ...(snap.dependencies.unusedRuntimeDependencies.length
      ? [`- **[LOW] DEP-UNUSED:** Unused runtime packages in package.json: \`${snap.dependencies.unusedRuntimeDependencies.join(', ')}\``]
      : [])
  ];
  return `# Technical Debt Register (Live Snapshot)

> **Generated:** ${snap.generatedAt} | **Tracked Items:** ${items.length}

${items.join('\n')}
`;
}

function buildRoadmapMd(snap) {
  return `# Engineering Development Roadmap (Live Snapshot)

> **Generated:** ${snap.generatedAt} | Linked dynamically to open security findings.

${snap.roadmap
  .map(
    (item) => `### ${item.id}: ${item.title}
- **Phase:** ${item.phase} | **Priority:** ${item.priority} | **Complexity:** ${item.complexity} | **Status:** \`${item.status}\`
- **Dependencies:** ${item.dependencies.length ? item.dependencies.join(', ') : 'None'}
- **Acceptance Criteria:** ${item.acceptanceCriteria}
`
  )
  .join('\n')}
`;
}

function buildChangelogMd(snap, historyIndex) {
  const commits = (snap.git.recentCommits || [])
    .map((c) => `- \`${c.hash}\` (${c.date}): ${c.message}`)
    .join('\n');

  const snapshots = (historyIndex.snapshots || [])
    .slice()
    .reverse()
    .slice(0, 12)
    .map(
      (s) =>
        `- **\`${s.snapshotId}\`** (\`${s.shortCommit}\`): Score **${s.verifiedScorePct}%** · Files \`${s.totalSourceFiles}\` · LOC \`${s.totalLinesOfCode}\` · Open Findings \`${s.openFindings}\``
    )
    .join('\n');

  return `# Project Intelligence Changelog

> **Latest Audit:** ${snap.generatedAt} | **Current Revision:** \`${snap.git.branch}@${snap.git.shortCommit}\`

## Recent Historical Audits

${snapshots || '- Initial snapshot'}

## Recent Git Commits

${commits}
`;
}

function buildMasterMd(snap) {
  const c = snap.comparison;
  return `# MASTER PROJECT ENGINEERING & TECHNICAL AUDIT REPORT

> **Auto-Generated by Agnnu Project Intelligence System**  
> **Snapshot ID:** \`${snap.snapshotId}\` · **Generated:** ${snap.generatedAt} · **Revision:** \`${snap.git.branch}@${snap.git.shortCommit}\`

---

## 1. Executive Summary

- **Project:** ${snap.metrics.package.name} v${snap.metrics.package.version} (Android \`${snap.build.android?.applicationId}\`, build \`${snap.build.android?.versionCode}\`)
- **Verified Readiness Score:** **${snap.readiness.verifiedScorePct}%** (**${snap.readiness.checksVerifiedPct}%** of checks verified) — **${snap.readiness.verdict}**
- **Security Findings:** Critical \`${snap.security.summary.critical}\` · High \`${snap.security.summary.high}\` · Medium \`${snap.security.summary.medium}\` · npm CVEs High \`${snap.security.npmAudit.vulnerabilities.high}\`
- **Testing & Build:** Vite Build \`${snap.build.status}\` (${snap.build.durationMs}ms, ${snap.build.bundleSizeKb} kB) · Total Tests \`${snap.testing.totalTests}\` (Passed \`${snap.testing.passedTests}\`, Failed \`${snap.testing.failedTests}\`, Skipped \`${snap.testing.skippedTests}\`)
- **Features Tracked:** \`${snap.features.length}\` features audited across \`${snap.metrics.code.totalSourceFiles}\` source modules (\`${snap.metrics.code.totalLinesOfCode}\` LOC)

## 2. Historical Delta (${c.hasPrevious ? `vs ${c.previousSnapshotId}` : 'Baseline Run'})

- **Code Growth:** ${c.codeDeltaFiles >= 0 ? '+' : ''}${c.codeDeltaFiles} files, ${c.codeDeltaLines >= 0 ? '+' : ''}${c.codeDeltaLines} LOC
- **Readiness Delta:** ${c.readinessScoreDelta >= 0 ? '+' : ''}${c.readinessScoreDelta}%
- **Build Size Delta:** ${c.bundleSizeDeltaKb >= 0 ? '+' : ''}${c.bundleSizeDeltaKb} kB
- **Issues Changed:** New=${c.newIssues.length}, Resolved=${c.resolvedIssues.length}, Reopened=${c.reopenedIssues.length}
- **Feature Status Changes:** ${c.featureStatusChanges.length}

## 3. Codebase & Dependency Snapshot

- **JS/JSX Modules:** ${snap.metrics.code.jsModules} · **Java Native Modules:** ${snap.metrics.code.javaModules} · **Build Scripts:** ${snap.metrics.code.buildScripts}
- **Largest Files:** ${snap.metrics.code.largestFiles.slice(0, 5).map((f) => `\`${f.path}\` (${f.lines} LOC)`).join(', ')}
- **Declared Env Variable Names (Redacted):** ${snap.metrics.environmentVarNames.map((n) => `\`${n}\``).join(', ')}
- **Unused Runtime Dependencies:** ${snap.dependencies.unusedRuntimeDependencies.join(', ') || 'None'}

## 4. Verification Boundaries & Excluded Private Assets

- Private credentials (\`.env\`, \`android/keystore.properties\`, \`*.jks\`) are never read or logged.
- Static personal portraits in \`public/\` (${snap.metrics.personalPublicMediaCount} files) are tracked strictly as path metadata count; no personal images are copied into reports or artifacts.
- External live Cloud Firestore Console rules, GCP scheduled backups, and Vercel dashboard logs remain unverified offline (\`UNKNOWN\`).

## 5. Linked Drill-Down Reports

- [ARCHITECTURE.md](./ARCHITECTURE.md) · [FEATURE_INVENTORY.md](./FEATURE_INVENTORY.md) · [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md)
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) · [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) · [TESTING_REPORT.md](./TESTING_REPORT.md)
- [DEPLOYMENT_DOCUMENTATION.md](./DEPLOYMENT_DOCUMENTATION.md) · [TECHNICAL_DEBT.md](./TECHNICAL_DEBT.md) · [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md)
- [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) · [CHANGELOG.md](./CHANGELOG.md)
`;
}

export async function generateAllReports(snapshot, historyIndex) {
  await writeJson(PATHS.reports, 'latest.json', snapshot);
  await writeJson(PATHS.reports, 'features.json', snapshot.features);
  await writeJson(PATHS.reports, 'security.json', snapshot.security);
  await writeJson(PATHS.reports, 'metrics.json', snapshot.metrics);
  await writeJson(PATHS.reports, 'readiness.json', snapshot.readiness);
  await writeJson(PATHS.reports, 'architecture.json', snapshot.architecture);
  await writeJson(PATHS.reports, 'api.json', snapshot.api);
  await writeJson(PATHS.reports, 'database.json', snapshot.database);
  await writeJson(PATHS.reports, 'deployment.json', snapshot.deployment);
  await writeJson(PATHS.reports, 'dependencies.json', snapshot.dependencies);
  await writeJson(PATHS.reports, 'roadmap.json', snapshot.roadmap);
  await writeJson(PATHS.reports, 'comparison.json', snapshot.comparison);
  await writeJson(PATHS.reports, 'activity.json', snapshot.activity);
  await writeJson(PATHS.reports, 'history-index.json', historyIndex);

  await writeMd('MASTER_PROJECT_REPORT.md', buildMasterMd(snapshot));
  await writeMd('ARCHITECTURE.md', buildArchitectureMd(snapshot));
  await writeMd('FEATURE_INVENTORY.md', buildFeatureMd(snapshot));
  await writeMd('DATABASE_DOCUMENTATION.md', buildDatabaseMd(snapshot));
  await writeMd('API_DOCUMENTATION.md', buildApiMd(snapshot));
  await writeMd('SECURITY_AUDIT.md', buildSecurityMd(snapshot));
  await writeMd('TESTING_REPORT.md', buildTestingMd(snapshot));
  await writeMd('DEPLOYMENT_DOCUMENTATION.md', buildDeploymentMd(snapshot));
  await writeMd('TECHNICAL_DEBT.md', buildDebtMd(snapshot));
  await writeMd('DEVELOPMENT_ROADMAP.md', buildRoadmapMd(snapshot));
  await writeMd('PRODUCTION_READINESS.md', buildReadinessMd(snapshot));
  await writeMd('CHANGELOG.md', buildChangelogMd(snapshot, historyIndex));
}
