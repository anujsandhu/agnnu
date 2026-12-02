import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COLOR_TOKENS,
  GESTURE_THRESHOLDS,
  SPRING_CONFIGS
} from '../src/config/designTokens.js';
import {
  deleteBucketItem,
  detectDeviceBindingFromState,
  getCachedBucketList,
  mergeCoupleState
} from '../src/services/firestore.js';
import {
  loadBucketOrder,
  normalizeTileOrder,
  saveBucketOrder
} from '../src/utils/tileOrder.js';
import {
  persistIdentityEverywhere,
  readIdentitySync
} from '../src/utils/identityPersistence.js';
import { useAppStore } from '../src/store/useAppStore.js';
import {
  getCachedDailyQuestion,
  getCachedHeroLine,
  getOrCreateDailyHeroLine,
  setCachedHeroLine
} from '../src/services/groq.js';

function installMockBrowserStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  let cookieStr = '';
  globalThis.document = {
    get cookie() {
      return cookieStr;
    },
    set cookie(v) {
      cookieStr = v.split(';')[0];
    }
  };
  return store;
}

test('design tokens define coherent themes, springs, and gesture thresholds', () => {
  assert.equal(COLOR_TOKENS.light.canvas, '#FAF6F2');
  assert.equal(COLOR_TOKENS.dark.canvas, '#121113');
  assert.equal(COLOR_TOKENS.romance.canvas, '#140B0F');
  assert.ok(GESTURE_THRESHOLDS.swipeDistance > 40);
  assert.ok(GESTURE_THRESHOLDS.pinchMaxScale > GESTURE_THRESHOLDS.pinchMinScale);
  assert.equal(SPRING_CONFIGS.snappy.type, 'spring');
});

test('mergeCoupleState merges old coupleLive and new coupleSignals cleanly', () => {
  const merged = mergeCoupleState(
    {
      dailyAnswers: { '2026-12-02': { anuj: 'Legacy phone answer' } },
      secretWhisper: { from: 'anuj', text: 'Legacy whisper', createdAt: 100 }
    },
    {
      dailyAnswers: { '2026-12-02': { anvesha: 'V4 phone answer' } },
      secretWhisper: { from: 'anvesha', text: 'New whisper', at: 250, createdAt: 250 }
    }
  );
  assert.equal(merged.dailyAnswers['2026-12-02'].anuj, 'Legacy phone answer');
  assert.equal(merged.dailyAnswers['2026-12-02'].anvesha, 'V4 phone answer');
  assert.equal(merged.secretWhisper.text, 'New whisper');
});

test('identityPersistence survives wiped localStorage via cookie recovery & device binding', () => {
  const store = installMockBrowserStorage();
  persistIdentityEverywhere({
    me: 'anvesha',
    pairedOnce: true,
    pairingCode: 'ZR42KP',
    deviceId: 'dev-persist-1'
  });
  store.clear();
  const recovered = readIdentitySync();
  assert.equal(recovered.me, 'anvesha');
  assert.equal(recovered.pairedOnce, true);
  assert.equal(recovered.pairingCode, 'ZR42KP');

  const bound = detectDeviceBindingFromState(
    {
      presence: { anuj: { deviceId: 'dev-persist-2' } },
      pairing: { code: 'ZR42KP', hostId: 'anuj' }
    },
    'dev-persist-2'
  );
  assert.equal(bound.me, 'anuj');
  assert.equal(bound.pairingCode, 'ZR42KP');
});

test('tileOrder normalizes dashboard layouts and persists custom bucket list order', () => {
  installMockBrowserStorage();
  const normalized = normalizeTileOrder(['loveNotes', 'hero', 'unknownTile']);
  assert.equal(normalized[0], 'loveNotes');
  assert.equal(normalized[1], 'hero');
  assert.ok(!normalized.includes('unknownTile'));

  saveBucketOrder('anuj', ['b-3', 'b-1', 'b-2']);
  assert.deepEqual(loadBucketOrder('anuj'), ['b-3', 'b-1', 'b-2']);
});

test('Zustand store tracks syncStatus and telemetry cleanly', () => {
  useAppStore.getState().setSyncStatus('synced');
  assert.equal(useAppStore.getState().syncStatus, 'synced');
  useAppStore.getState().recordPerfTelemetry({ bootMs: 42, workerActive: true });
  assert.equal(useAppStore.getState().perfTelemetry.bootMs, 42);
  assert.equal(useAppStore.getState().perfTelemetry.workerActive, true);
});

test('deleteBucketItem removes seed items permanently without resurrecting defaults', async () => {
  installMockBrowserStorage();
  const initial = getCachedBucketList();
  assert.ok(initial.some((b) => b.id === 'b-1'));
  await deleteBucketItem('b-1');
  const afterOne = getCachedBucketList();
  assert.ok(!afterOne.some((b) => b.id === 'b-1'));

  await deleteBucketItem('b-2');
  await deleteBucketItem('b-3');
  const afterAll = getCachedBucketList();
  assert.deepEqual(afterAll, []);
});

test('mergeCoupleState merges songOfTheDay and includes song tile in defaults', () => {
  const normalized = normalizeTileOrder(['hero']);
  assert.ok(normalized.includes('song'));

  const merged = mergeCoupleState(
    { songOfTheDay: { url: 'https://youtu.be/old11111111', title: 'Old', updatedAt: 100 } },
    { songOfTheDay: { url: 'https://youtu.be/new22222222', videoId: 'new22222222', title: 'New', updatedAt: 250 } }
  );
  assert.equal(merged.songOfTheDay.videoId, 'new22222222');
  assert.equal(merged.songOfTheDay.title, 'New');
});

test('getOrCreateDailyHeroLine reuses cached daily line without re-fetching Groq', async () => {
  installMockBrowserStorage();
  const key = 'anuj:2026-12-02';
  setCachedHeroLine(key, 'You remain my calmest thought every single evening.');
  assert.equal(getCachedHeroLine(key), 'You remain my calmest thought every single evening.');

  const reused = await getOrCreateDailyHeroLine(key, { myName: 'Anuj', partnerName: 'Anvesha' });
  assert.equal(reused, 'You remain my calmest thought every single evening.');
  assert.equal(getCachedDailyQuestion('2026-12-02'), '');
});

test('mergeCoupleState merges partner deviceStatus cleanly by updatedAt', () => {
  const merged = mergeCoupleState(
    {
      deviceStatus: {
        anuj: { ringerMode: 'normal', airplaneMode: false, batteryPct: 80, updatedAt: 100 },
        anvesha: { ringerMode: 'normal', airplaneMode: false, batteryPct: 60, updatedAt: 100 }
      }
    },
    {
      deviceStatus: {
        anvesha: { ringerMode: 'silent', dndActive: true, airplaneMode: true, batteryPct: 45, updatedAt: 250 }
      }
    }
  );
  assert.equal(merged.deviceStatus.anuj.ringerMode, 'normal');
  assert.equal(merged.deviceStatus.anvesha.ringerMode, 'silent');
  assert.equal(merged.deviceStatus.anvesha.dndActive, true);
  assert.equal(merged.deviceStatus.anvesha.airplaneMode, true);
  assert.equal(merged.deviceStatus.anvesha.batteryPct, 45);
});

test('mergeCoupleState preserves customMoods and customQuickNotes cleanly', () => {
  const merged = mergeCoupleState({
    customMoods: ['Cozy ☕', 'Missing you 🤍'],
    customQuickNotes: [{ label: 'Chai date?', text: 'Wanna grab chai together?' }]
  });
  assert.deepEqual(merged.customMoods, ['Cozy ☕', 'Missing you 🤍']);
  assert.equal(merged.customQuickNotes[0].label, 'Chai date?');
});
