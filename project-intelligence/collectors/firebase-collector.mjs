import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

export async function collectFirebaseInfo({ filesystem } = {}) {
  const firebaseJson = JSON.parse(await fs.readFile(resolve(PATHS.repoRoot, 'firebase.json'), 'utf8').catch(() => '{}'));
  const firestoreRulesRaw = await fs.readFile(resolve(PATHS.repoRoot, 'firestore.rules'), 'utf8').catch(() => '');
  const firestoreJsRaw = await fs.readFile(resolve(PATHS.repoRoot, 'src/services/firestore.js'), 'utf8').catch(() => '');
  const indexesExists = await fs.access(resolve(PATHS.repoRoot, 'firestore.indexes.json')).then(() => true).catch(() => false);

  const ruleMatches = [];
  for (const m of firestoreRulesRaw.matchAll(/match\s+\/([A-Za-z0-9_]+)\/\{[^}]+\}\s*\{\s*allow\s+([^;]+);/g)) {
    ruleMatches.push({ collection: m[1], rule: `allow ${m[2]}` });
  }

  const singleTenantRefs = {
    coupleSignalsDoc: /COUPLE_SIGNAL_DOC_PATH\s*=\s*\['appSettings',\s*'coupleSignals'\]/.test(firestoreJsRaw),
    coupleLiveDoc: /COUPLE_DOC_PATH\s*=\s*\['appSettings',\s*'coupleLive'\]/.test(firestoreJsRaw),
    lockDoc: /LOCK_DOC_PATH\s*=\s*\['appSettings',\s*'lock'\]/.test(firestoreJsRaw),
    appReleaseDoc: /APP_RELEASE_DOC_PATH\s*=\s*\['appSettings',\s*'appRelease'\]/.test(firestoreJsRaw),
    legacyMirrorWrites: /mirrorSignalToLegacy/.test(firestoreJsRaw)
  };

  const hasEnvConfigured = Boolean(filesystem?.hasEnvFile);

  return {
    configFile: Boolean(firebaseJson.firestore),
    rulesFilePresent: Boolean(firestoreRulesRaw),
    indexesFilePresent: indexesExists,
    rules: ruleMatches,
    singleTenantDocs: singleTenantRefs,
    checkinsQueryLimit: Number(firestoreJsRaw.match(/limit\((\d+)\)/)?.[1] || 0),
    unboundedDailyAnswersMap: /dailyAnswers:\s*\{\s*\[dayKey\]/.test(firestoreJsRaw),
    sampleReseedOnEmpty: /items\.length\s*\?\s*items\s*:\s*DEFAULT_/.test(firestoreJsRaw),
    localEnvPresent: hasEnvConfigured,
    liveConnectivityVerified: false,
    liveVerificationNote: 'External Cloud Firestore & Firebase Auth Console states are not queried automatically during offline/static audits.'
  };
}
