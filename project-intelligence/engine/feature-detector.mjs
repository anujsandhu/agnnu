import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

export async function analyzeFeatures({ filesystem, git, testResults, build }) {
  const baseline = JSON.parse(await fs.readFile(resolve(PATHS.config, 'features.baseline.json'), 'utf8'));
  const modMap = new Map(filesystem.modules.map((m) => [m.path, m]));
  const changedSet = new Set([
    ...(git.modifiedFiles || []),
    ...(git.stagedFiles || []),
    ...(git.untrackedFiles || []),
    ...(git.changesSincePreviousCommit?.added || []),
    ...(git.changesSincePreviousCommit?.modified || [])
  ]);

  const results = [];
  for (const spec of baseline) {
    const allPaths = [...(spec.frontendPaths || []), ...(spec.backendPaths || [])];
    const presentPaths = [];
    const missingPaths = [];
    let latestMtime = null;

    for (const p of allPaths) {
      const mod = modMap.get(p);
      const exists = Boolean(mod) || await fs.access(resolve(PATHS.repoRoot, p)).then(() => true).catch(() => false);
      if (exists) {
        presentPaths.push(p);
        const mtime = mod?.mtimeIso || null;
        if (mtime && (!latestMtime || mtime > latestMtime)) {
          latestMtime = mtime;
        }
      } else {
        missingPaths.push(p);
      }
    }

    const touchedSincePrev = allPaths.some((p) => changedSet.has(p));

    // Re-evaluate known dynamic signals rather than blindly copying baseline
    let completionStatus = spec.baselineStatus;
    let verificationStatus = 'Static code inspection';
    const knownIssues = [...(spec.knownIssues || [])];

    if (spec.id === 'F-23') {
      if (!testResults?.android?.instrumentedTest?.packageMismatch && testResults?.android?.instrumentedTest?.present) {
        completionStatus = 'Implemented but unverified';
        const idx = knownIssues.findIndex((x) => /com\.getcapacitor\.app/i.test(x));
        if (idx >= 0) knownIssues.splice(idx, 1);
      } else {
        completionStatus = 'Broken';
      }
      verificationStatus = 'Gradle applicationId cross-check';
    } else if (missingPaths.length > 0 && presentPaths.length === 0) {
      completionStatus = 'Planned';
      verificationStatus = 'Source files absent';
    } else if (build.status === 'success' && completionStatus === 'Implemented') {
      verificationStatus = 'Production build compiled cleanly + static inspection';
    } else if (build.status === 'success') {
      verificationStatus = `${spec.verificationMethod} (build succeeded, runtime/E2E unexecuted)`;
    }

    results.push({
      id: spec.id,
      name: spec.name,
      description: spec.description,
      frontendPaths: spec.frontendPaths,
      backendPaths: spec.backendPaths,
      databaseDependencies: spec.databaseDependencies,
      apiDependencies: spec.apiDependencies,
      testCoverage: testResults?.hasAppJsTests ? 'partial' : spec.id === 'F-23' ? 'broken_stub' : 'none',
      lastModified: latestMtime,
      changedSincePrevious: touchedSincePrev,
      missingPaths,
      verificationStatus,
      completionStatus,
      knownIssues
    });
  }

  return results;
}
