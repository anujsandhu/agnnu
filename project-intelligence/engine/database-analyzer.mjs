export function analyzeDatabase(firebase) {
  return {
    provider: 'Google Cloud Firestore (NoSQL) + Client IndexedDB (living_portrait_cache_v1) + localStorage',
    collections: [
      { name: 'portraits', type: 'Collection', indexedOn: 'createdAt', queryBound: 'Unbounded' },
      { name: 'dailyCheckins', type: 'Collection', indexedOn: 'dateKey', queryBound: `limit(${firebase.checkinsQueryLimit || 30})` },
      { name: 'bucketList', type: 'Collection', indexedOn: 'createdAt', queryBound: 'Unbounded' },
      { name: 'loveNotes', type: 'Collection', indexedOn: 'createdAt', queryBound: 'Unbounded' },
      { name: 'specialDates', type: 'Collection', indexedOn: 'createdAt', queryBound: 'Unbounded' },
      { name: 'appSettings/coupleSignals', type: 'Singleton Doc', indexedOn: 'N/A', queryBound: '<1 KB hot state' },
      { name: 'appSettings/coupleLive', type: 'Singleton Doc', indexedOn: 'N/A', queryBound: 'Unbounded dailyAnswers map' },
      { name: 'appSettings/lock', type: 'Singleton Doc', indexedOn: 'N/A', queryBound: '1 PIN hash' },
      { name: 'appSettings/appRelease', type: 'Singleton Doc', indexedOn: 'N/A', queryBound: 'Optional release metadata' }
    ],
    securityRules: firebase.rules,
    dataConsistencyRisks: [
      firebase.unboundedDailyAnswersMap ? 'coupleLive.dailyAnswers grows monotonically inside one 1 MiB document' : null,
      firebase.sampleReseedOnEmpty ? 'bucketList/loveNotes fall back to defaults when collection becomes empty' : null,
      firebase.singleTenantDocs?.legacyMirrorWrites ? 'Dual-write mirrorSignalToLegacy doubles write volume' : null
    ].filter(Boolean)
  };
}
