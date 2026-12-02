import { runIntelligence } from '../engine/orchestrator.mjs';

function parseArgs(argv) {
  const opts = {
    mode: 'all',
    saveHistory: true,
    skipOutdated: false,
    runGradleTests: true
  };
  for (const arg of argv) {
    if (arg.startsWith('--mode=')) opts.mode = arg.slice(7);
    else if (arg === '--no-history') opts.saveHistory = false;
    else if (arg === '--skip-outdated') opts.skipOutdated = true;
    else if (arg === '--no-gradle') opts.runGradleTests = false;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.mode === 'scan') {
  opts.saveHistory = false;
  opts.skipOutdated = true;
}

try {
  const { snapshot, historyIndex } = await runIntelligence(opts);
  const { git, metrics, readiness, security, testing, build, comparison } = snapshot;

  console.log(`=== Agnnu Project Intelligence (${opts.mode}) ===`);
  console.log(`Snapshot   : ${snapshot.snapshotId} (${git.branch}@${git.shortCommit})`);
  console.log(`Readiness  : ${readiness.verifiedScorePct}% (${readiness.checksVerifiedPct}% verified) — ${readiness.verdict}`);
  console.log(`Codebase   : ${metrics.code.totalSourceFiles} modules, ${metrics.code.totalLinesOfCode} LOC`);
  console.log(`Build      : ${build.status} (${build.durationMs}ms, ${build.bundleSizeKb} kB, ${build.assetCount} assets)`);
  console.log(`Tests      : ${testing.passedTests}/${testing.totalTests} passed, ${testing.failedTests} failed, ${testing.skippedTests} skipped`);
  console.log(`Security   : Critical ${security.summary.critical} | High ${security.summary.high} | Medium ${security.summary.medium} | npm High ${security.npmAudit.vulnerabilities.high}`);
  console.log(`History    : ${historyIndex.count} snapshots (Δ LOC ${comparison.codeDeltaLines}, Δ Score ${comparison.readinessScoreDelta}%)`);
} catch (err) {
  console.error('Intelligence run failed:', err);
  process.exit(1);
}
