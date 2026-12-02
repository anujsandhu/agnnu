export function analyzeDependencies(npm, securitySignals) {
  const vulnMap = new Map(
    (securitySignals?.npmAudit?.packages || []).map((p) => [p.name, p.severity])
  );

  const inventory = [
    ...Object.entries(npm.dependencies || {}).map(([name, version]) => ({
      name,
      version,
      kind: 'runtime',
      usedInSource: npm.usedInSource.includes(name),
      outdated: npm.outdatedPackages?.[name] || null,
      vulnerability: vulnMap.get(name) || null
    })),
    ...Object.entries(npm.devDependencies || {}).map(([name, version]) => ({
      name,
      version,
      kind: 'dev',
      usedInSource: npm.usedInSource.includes(name),
      outdated: npm.outdatedPackages?.[name] || null,
      vulnerability: vulnMap.get(name) || null
    }))
  ];

  return {
    totalDeclared: npm.totalDeclared,
    runtimeCount: npm.dependencyCount,
    devCount: npm.devDependencyCount,
    unusedRuntimeDependencies: npm.unusedDependencies,
    outdatedStatus: npm.outdatedStatus,
    outdatedCount: Object.keys(npm.outdatedPackages || {}).length,
    auditStatus: securitySignals?.npmAudit?.status || 'unknown',
    vulnerabilities: securitySignals?.npmAudit?.vulnerabilities || { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 },
    inventory
  };
}
