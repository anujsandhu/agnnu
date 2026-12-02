export function compareSnapshots(current, previous) {
  if (!previous) {
    return {
      hasPrevious: false,
      previousSnapshotId: null,
      summary: 'Initial baseline snapshot — no prior snapshot for delta computation.',
      codeDeltaLines: 0,
      codeDeltaFiles: 0,
      readinessScoreDelta: 0,
      buildDurationDeltaMs: 0,
      bundleSizeDeltaKb: 0,
      newIssues: (current.security?.findings || []).map((f) => f.id),
      resolvedIssues: [],
      reopenedIssues: [],
      newFeatures: (current.features || []).map((f) => f.id),
      removedFeatures: [],
      changedDependencies: [],
      featureStatusChanges: []
    };
  }

  const prevFindings = new Map((previous.security?.findings || []).map((f) => [f.id, f]));
  const currFindings = new Map((current.security?.findings || []).map((f) => [f.id, f]));

  const newIssues = [];
  const resolvedIssues = [];
  const reopenedIssues = [];

  for (const [id, f] of currFindings) {
    const prev = prevFindings.get(id);
    if (!prev && f.status !== 'FIXED') newIssues.push(id);
    else if (f.status === 'REOPENED' && prev?.status !== 'REOPENED') reopenedIssues.push(id);
    else if (f.status === 'FIXED' && prev && prev.status !== 'FIXED') resolvedIssues.push(id);
  }

  const prevFeatures = new Map((previous.features || []).map((f) => [f.id, f]));
  const currFeatures = new Map((current.features || []).map((f) => [f.id, f]));
  const newFeatures = [...currFeatures.keys()].filter((id) => !prevFeatures.has(id));
  const removedFeatures = [...prevFeatures.keys()].filter((id) => !currFeatures.has(id));
  const featureStatusChanges = [];

  for (const [id, f] of currFeatures) {
    const pf = prevFeatures.get(id);
    if (pf && pf.completionStatus !== f.completionStatus) {
      featureStatusChanges.push({ id, name: f.name, from: pf.completionStatus, to: f.completionStatus });
    }
  }

  const prevDeps = new Map((previous.dependencies?.inventory || []).map((d) => [`${d.kind}:${d.name}`, d.version]));
  const changedDependencies = [];
  for (const d of current.dependencies?.inventory || []) {
    const key = `${d.kind}:${d.name}`;
    const prevVer = prevDeps.get(key);
    if (!prevVer) changedDependencies.push({ name: d.name, change: 'added', to: d.version });
    else if (prevVer !== d.version) changedDependencies.push({ name: d.name, change: 'updated', from: prevVer, to: d.version });
  }
  for (const [key, ver] of prevDeps) {
    const [kind, name] = key.split(':');
    const stillPresent = (current.dependencies?.inventory || []).some((d) => d.kind === kind && d.name === name);
    if (!stillPresent) changedDependencies.push({ name, change: 'removed', from: ver });
  }

  const prevLines = previous.metrics?.code?.totalLinesOfCode || 0;
  const currLines = current.metrics?.code?.totalLinesOfCode || 0;
  const prevFiles = previous.metrics?.code?.totalSourceFiles || 0;
  const currFiles = current.metrics?.code?.totalSourceFiles || 0;

  return {
    hasPrevious: true,
    previousSnapshotId: previous.snapshotId,
    previousCommit: previous.git?.shortCommit || null,
    codeDeltaLines: currLines - prevLines,
    codeDeltaFiles: currFiles - prevFiles,
    readinessScoreDelta: Number(((current.readiness?.verifiedScorePct || 0) - (previous.readiness?.verifiedScorePct || 0)).toFixed(1)),
    buildDurationDeltaMs: (current.metrics?.build?.durationMs || 0) - (previous.metrics?.build?.durationMs || 0),
    bundleSizeDeltaKb: Number(((current.metrics?.build?.bundleSizeKb || 0) - (previous.metrics?.build?.bundleSizeKb || 0)).toFixed(2)),
    newIssues,
    resolvedIssues,
    reopenedIssues,
    newFeatures,
    removedFeatures,
    changedDependencies,
    featureStatusChanges
  };
}
