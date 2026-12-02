export function analyzeRepository(git, filesystem) {
  const byDir = {};
  for (const mod of filesystem.modules) {
    const top = mod.path.split('/').slice(0, 2).join('/');
    if (!byDir[top]) byDir[top] = { files: 0, lines: 0 };
    byDir[top].files += 1;
    byDir[top].lines += mod.lines;
  }

  return {
    scannedAt: new Date().toISOString(),
    gitRevision: {
      branch: git.branch,
      commit: git.commit,
      shortCommit: git.shortCommit,
      commitTimestamp: git.commitTimestamp,
      dirty: git.workingTreeDirty
    },
    counts: filesystem.counts,
    directoryBreakdown: Object.entries(byDir)
      .map(([dir, stats]) => ({ dir, ...stats }))
      .sort((a, b) => b.lines - a.lines),
    largestFiles: filesystem.largestFiles,
    todos: filesystem.todos,
    envVarNames: filesystem.envVarNames
  };
}
