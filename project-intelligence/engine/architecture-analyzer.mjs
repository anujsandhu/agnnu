export function analyzeArchitecture({ filesystem, build, firebase, deployment }) {
  const appJsx = filesystem.modules.find((m) => m.path === 'src/App.jsx');
  const componentCount = filesystem.modules.filter((m) => m.path.startsWith('src/components/')).length;
  const serviceCount = filesystem.modules.filter((m) => m.path.startsWith('src/services/')).length;
  const utilCount = filesystem.modules.filter((m) => m.path.startsWith('src/utils/')).length;
  const nativeJavaCount = filesystem.modules.filter((m) => m.ext === '.java').length;

  const smells = [];
  if (appJsx && appJsx.lines > 1200) {
    smells.push({
      id: 'ARCH-MONO-APP',
      severity: 'MEDIUM',
      file: 'src/App.jsx',
      detail: `Root component has ${appJsx.lines} LOC combining lock, sync, GPS, updater, permissions, and tab routing.`
    });
  }
  if (firebase.singleTenantDocs?.coupleSignalsDoc) {
    smells.push({
      id: 'ARCH-SINGLE-TENANT',
      severity: 'HIGH',
      file: 'src/services/firestore.js',
      detail: 'Couple state relies on fixed singleton documents (appSettings/coupleSignals & coupleLive) and hardcoded partner keys.'
    });
  }
  if (firebase.singleTenantDocs?.legacyMirrorWrites) {
    smells.push({
      id: 'ARCH-DUAL-WRITE',
      severity: 'MEDIUM',
      file: 'src/services/firestore.js',
      detail: 'mirrorSignalToLegacy writes twice on every ephemeral ping/location/alarm update.'
    });
  }

  return {
    pattern: 'Serverless Client-First Hybrid (React 19 + Vite 8 + Capacitor 9 Android + Cloud Firestore + Cloudinary)',
    customBackendPresent: false,
    layers: {
      frontend: { components: componentCount, services: serviceCount, utils: utilCount, entryLines: appJsx?.lines || 0 },
      androidNative: {
        javaModules: nativeJavaCount,
        applicationId: build.androidMeta?.applicationId || 'unknown',
        sdk: `${build.androidMeta?.minSdkVersion}-${build.androidMeta?.targetSdkVersion}`
      },
      database: { provider: 'Google Cloud Firestore', singleTenantSingletonDocs: true },
      hosting: { web: deployment.vercel?.configured ? 'Vercel Static' : 'Unknown', pwaCache: deployment.pwa?.serviceWorkerCacheName }
    },
    architecturalRisks: smells
  };
}
