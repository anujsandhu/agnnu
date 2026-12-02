import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';
import { validateLatestSnapshot } from '../schemas/validators.mjs';
import { collectGitInfo } from '../collectors/git-collector.mjs';
import { collectFilesystemInfo } from '../collectors/filesystem-collector.mjs';
import { collectNpmInfo } from '../collectors/npm-collector.mjs';
import { collectTestResults } from '../collectors/test-collector.mjs';
import { collectBuildInfo } from '../collectors/build-collector.mjs';
import { collectSecuritySignals } from '../collectors/security-collector.mjs';
import { collectFirebaseInfo } from '../collectors/firebase-collector.mjs';
import { collectDeploymentInfo } from '../collectors/deployment-collector.mjs';
import { analyzeRepository } from './repository-scanner.mjs';
import { analyzeArchitecture } from './architecture-analyzer.mjs';
import { analyzeFeatures } from './feature-detector.mjs';
import { analyzeDependencies } from './dependency-analyzer.mjs';
import { analyzeSecurity } from './security-analyzer.mjs';
import { analyzeTesting } from './testing-analyzer.mjs';
import { analyzeBuild } from './build-analyzer.mjs';
import { analyzePerformance } from './performance-analyzer.mjs';
import { analyzeApis } from './api-analyzer.mjs';
import { analyzeDatabase } from './database-analyzer.mjs';
import { analyzeDeployment } from './deployment-analyzer.mjs';
import { evaluateReadiness } from './readiness-engine.mjs';
import { compareSnapshots } from './historical-comparator.mjs';
import { generateAllReports } from './report-generator.mjs';

function makeSnapshotId(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '').replace(/\d{3}Z$/, 'Z');
}

async function loadPreviousSnapshots() {
  await fs.mkdir(PATHS.history, { recursive: true });
  const entries = await fs.readdir(PATHS.history, { withFileTypes: true }).catch(() => []);
  const ids = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const list = [];
  for (const id of ids) {
    const raw = await fs.readFile(resolve(PATHS.history, id, 'snapshot.json'), 'utf8').catch(() => null);
    if (!raw) continue;
    try {
      list.push(JSON.parse(raw));
    } catch {
      // Ignore corrupt partial folder
    }
  }
  return list;
}

async function loadLatestCachedReport() {
  const raw = await fs.readFile(resolve(PATHS.reports, 'latest.json'), 'utf8').catch(() => null);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function buildRoadmapWithStatus(roadmapConfig, securityFindings) {
  const findingStatus = new Map(securityFindings.map((f) => [f.id, f.status]));
  return roadmapConfig.map((item) => {
    const rel = item.relatedFindings || [];
    let status = 'PLANNED';
    if (rel.length > 0 && rel.every((fid) => findingStatus.get(fid) === 'FIXED')) {
      status = 'COMPLETED';
    } else if (rel.some((fid) => findingStatus.get(fid) === 'IN_PROGRESS')) {
      status = 'IN_PROGRESS';
    }
    return { ...item, status };
  });
}

export async function runIntelligence({
  mode = 'all',
  saveHistory = true,
  skipOutdated = false,
  runGradleTests = true
} = {}) {
  const activity = [];
  const logEvent = (stage, status, detail = '') => {
    activity.push({ timestamp: new Date().toISOString(), stage, status, detail });
  };

  logEvent('audit', 'started', `Triggered intelligence run (${mode})`);

  const priorSnapshots = await loadPreviousSnapshots();
  const previousSnapshot = priorSnapshots.length ? priorSnapshots[priorSnapshots.length - 1] : null;
  const cachedLatest = await loadLatestCachedReport();
  const previousCommit = previousSnapshot?.git?.commit || cachedLatest?.git?.commit || null;

  if (mode === 'compare') {
    const currSnap = priorSnapshots.length ? priorSnapshots[priorSnapshots.length - 1] : cachedLatest;
    const prevSnap = priorSnapshots.length >= 2 ? priorSnapshots[priorSnapshots.length - 2] : null;
    if (!currSnap) {
      throw new Error('No snapshots found to compare. Run "npm run intelligence:audit" first.');
    }
    currSnap.comparison = compareSnapshots(currSnap, prevSnap);
    await fs.writeFile(resolve(PATHS.reports, 'comparison.json'), JSON.stringify(currSnap.comparison, null, 2) + '\n', 'utf8');
    await fs.writeFile(resolve(PATHS.reports, 'latest.json'), JSON.stringify(currSnap, null, 2) + '\n', 'utf8');
    const historyIndex = JSON.parse(await fs.readFile(resolve(PATHS.reports, 'history-index.json'), 'utf8').catch(() => '{"count":0,"snapshots":[]}'));
    return { snapshot: currSnap, historyIndex };
  }

  const shouldRunBuild = mode === 'all' || mode === 'build' || mode === 'audit';
  const shouldRunTests = mode === 'all' || mode === 'test' || mode === 'audit';
  const shouldRunSecurityAudit = mode === 'all' || mode === 'security' || mode === 'audit';

  const [git, filesystem, firebase, deploymentRaw] = await Promise.all([
    collectGitInfo(previousCommit),
    collectFilesystemInfo(),
    collectFirebaseInfo({}),
    collectDeploymentInfo()
  ]);
  logEvent('repository', 'completed', `Scanned ${filesystem.counts.totalSourceModules} modules (${filesystem.counts.totalLinesOfCode} LOC)`);

  const [npm, securitySignals, testRaw, buildRaw] = await Promise.all([
    collectNpmInfo({ modules: filesystem.modules, skipOutdated: skipOutdated || mode === 'scan' }),
    collectSecuritySignals({ filesystem, runAudit: shouldRunSecurityAudit }),
    collectTestResults({ runTests: shouldRunTests, runGradleTests: shouldRunTests && runGradleTests }),
    collectBuildInfo({ runBuild: shouldRunBuild })
  ]);

  if (shouldRunBuild) logEvent('build', buildRaw.status, `Duration ${buildRaw.durationMs}ms, ${buildRaw.totalBundleKb} kB`);
  if (shouldRunTests) logEvent('tests', testRaw.failedTests > 0 ? 'failed_checks' : 'completed', `${testRaw.passedTests}/${testRaw.totalTests} passed`);
  if (shouldRunSecurityAudit) logEvent('security', 'completed', `npm audit status: ${securitySignals.npmAudit.status}`);

  const repoSummary = analyzeRepository(git, filesystem);
  const features = await analyzeFeatures({ filesystem, git, testResults: testRaw, build: buildRaw });
  const dependencies = analyzeDependencies(npm, securitySignals);
  const security = analyzeSecurity({
    securitySignals,
    previousFindings: previousSnapshot?.security?.findings || cachedLatest?.security?.findings || []
  });
  const testing = analyzeTesting(testRaw);
  const build = analyzeBuild(buildRaw);
  const architecture = analyzeArchitecture({ filesystem, build: buildRaw, firebase, deployment: deploymentRaw });
  const performance = await analyzePerformance({ build: buildRaw, filesystem });
  const api = await analyzeApis();
  const database = analyzeDatabase(firebase);
  const deployment = analyzeDeployment({ deployment: deploymentRaw, build: buildRaw });

  const readiness = evaluateReadiness({
    security,
    testing,
    build,
    dependencies,
    deployment: deploymentRaw,
    performance,
    firebase
  });
  logEvent('readiness', 'completed', `Score ${readiness.verifiedScorePct}% (${readiness.checksVerifiedPct}% verified)`);

  const roadmapConfig = JSON.parse(await fs.readFile(resolve(PATHS.config, 'roadmap.json'), 'utf8'));
  const roadmap = buildRoadmapWithStatus(roadmapConfig, security.findings);

  const now = new Date();
  let snapshotId = makeSnapshotId(now);
  if (priorSnapshots.some((s) => s.snapshotId === snapshotId)) {
    snapshotId = `${snapshotId}-${Math.random().toString(36).slice(2, 5)}`;
  }

  const metrics = {
    package: { name: npm.packageName, version: npm.version },
    code: {
      totalSourceFiles: filesystem.counts.totalSourceModules,
      totalLinesOfCode: filesystem.counts.totalLinesOfCode,
      jsModules: filesystem.counts.jsModules,
      javaModules: filesystem.counts.javaModules,
      buildScripts: filesystem.counts.buildScripts,
      largestFiles: filesystem.largestFiles,
      todoCount: filesystem.todos.length
    },
    build: {
      status: build.status,
      durationMs: build.durationMs,
      bundleSizeKb: build.bundleSizeKb,
      assetCount: build.assetCount,
      warningsCount: build.warnings.length,
      errorsCount: build.errors.length
    },
    testing: {
      totalTests: testing.totalTests,
      passedTests: testing.passedTests,
      failedTests: testing.failedTests,
      skippedTests: testing.skippedTests,
      functionalCoveragePct: testing.functionalAppCoveragePct
    },
    security: {
      totalFindings: security.findings.length,
      openCritical: security.summary.critical,
      openHigh: security.summary.high,
      openMedium: security.summary.medium,
      npmAuditHigh: security.npmAudit.vulnerabilities.high
    },
    environmentVarNames: filesystem.envVarNames,
    personalPublicMediaCount: filesystem.personalPublicMedia.length
  };

  const draftSnapshot = {
    snapshotId,
    generatedAt: now.toISOString(),
    mode,
    git,
    repository: repoSummary,
    architecture,
    features,
    dependencies,
    security,
    testing,
    build,
    performance,
    api,
    database,
    deployment,
    readiness,
    metrics,
    roadmap,
    activity
  };

  draftSnapshot.comparison = compareSnapshots(draftSnapshot, previousSnapshot);
  validateLatestSnapshot(draftSnapshot);

  if (saveHistory) {
    const snapDir = resolve(PATHS.history, snapshotId);
    await fs.mkdir(snapDir, { recursive: true });
    await fs.writeFile(resolve(snapDir, 'snapshot.json'), JSON.stringify(draftSnapshot, null, 2) + '\n', 'utf8');
    priorSnapshots.push(draftSnapshot);
    logEvent('history', 'saved', `Immutable snapshot stored at history/${snapshotId}`);
  }

  const historyIndex = {
    updatedAt: now.toISOString(),
    count: priorSnapshots.length,
    snapshots: priorSnapshots.map((s) => ({
      snapshotId: s.snapshotId,
      generatedAt: s.generatedAt,
      shortCommit: s.git?.shortCommit || 'unknown',
      branch: s.git?.branch || 'unknown',
      verifiedScorePct: s.readiness?.verifiedScorePct || 0,
      checksVerifiedPct: s.readiness?.checksVerifiedPct || 0,
      totalSourceFiles: s.metrics?.code?.totalSourceFiles || 0,
      totalLinesOfCode: s.metrics?.code?.totalLinesOfCode || 0,
      openFindings: s.security?.summary?.totalOpen || 0,
      buildStatus: s.build?.status || 'unknown',
      bundleSizeKb: s.build?.bundleSizeKb || 0
    }))
  };

  await generateAllReports(draftSnapshot, historyIndex);
  logEvent('reports', 'completed', 'Generated reports/*.json & docs/project-audit/*.md');

  // Re-write activity.json cleanly with final event included
  await fs.writeFile(resolve(PATHS.reports, 'activity.json'), JSON.stringify(activity, null, 2) + '\n', 'utf8');

  return { snapshot: draftSnapshot, historyIndex };
}
