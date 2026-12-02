export function analyzeBuild(build) {
  return {
    status: build.status,
    durationMs: build.durationMs,
    bundleSizeKb: build.totalBundleKb,
    assetCount: build.assetCount,
    largestChunks: build.largestChunks,
    warnings: build.warnings,
    errors: build.errors,
    android: build.androidMeta,
    capacitor: build.capacitorConfig,
    versionManifest: build.versionManifest,
    releaseArtifacts: build.releaseArtifacts
  };
}
