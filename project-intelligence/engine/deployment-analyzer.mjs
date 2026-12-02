export function analyzeDeployment({ deployment, build }) {
  return {
    vercel: deployment.vercel,
    pwa: deployment.pwa,
    ciCd: deployment.ciCd,
    android: {
      packageId: build.androidMeta?.applicationId,
      versionName: build.androidMeta?.versionName,
      versionCode: build.androidMeta?.versionCode,
      targetSdk: build.androidMeta?.targetSdkVersion,
      releaseArtifactsCount: build.releaseArtifacts?.length || 0,
      artifacts: build.releaseArtifacts || []
    },
    externalVerified: deployment.externalDeploymentVerified,
    note: deployment.note
  };
}
