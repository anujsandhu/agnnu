import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  clearBlobUrlCache,
  getBlobUrlCacheSize,
  revokeCachedMediaUrl
} from '../src/utils/imageCache.js';
import { getCloudinarySrcSet, getCloudinaryThumbUrl } from '../src/services/cloudinary.js';
import {
  getPerfMetricsSnapshot,
  isMonitoringEnabled,
  recordImageCacheEvent,
  recordScreenTransition,
  recordSyncTelemetry,
  setMonitoringEnabled
} from '../src/utils/monitoring.js';
import {
  CONNECTION_STATE,
  LocalDatabase,
  MemoryDatabaseAdapter,
  MessagingEngine,
  NetworkMonitor,
  OPS,
  SyncEngine,
  SyncQueue
} from '../src/services/offline/index.js';
import { calculateBackoffMs } from '../src/services/offline/RetryManager.js';

const readSrc = (rel) => readFileSync(resolve(process.cwd(), rel), 'utf8');

test('P3-B/C: FocusTimerCard isolated from StudyTabView, tab views memoized & popLayout removed', () => {
  const studySrc = readSrc('src/components/StudyTabView.jsx');
  const timerSrc = readSrc('src/components/study/FocusTimerCard.jsx');
  const appSrc = readSrc('src/App.jsx');
  const coupleSrc = readSrc('src/components/CoupleSpaceView.jsx');
  const dailySrc = readSrc('src/components/DailyCheckinView.jsx');
  const albumSrc = readSrc('src/components/AlbumView.jsx');

  assert.equal(/setInterval\(/.test(studySrc), false, 'StudyTabView must not run 1s timer interval');
  assert.equal(/memo\(function FocusTimerCard/.test(timerSrc), true);
  assert.equal(/mode="popLayout"/.test(appSrc), false, 'popLayout forces dual-subtree sync layout measurement');
  assert.equal(/lazy\(\(\)\s*=>\s*import\('\.\/components\/CoupleSpaceView\.jsx'\)\)/.test(appSrc), true);
  assert.equal(/memo\(function CoupleSpaceView/.test(coupleSrc), true);
  assert.equal(/memo\(function DailyCheckinView/.test(dailySrc), true);
  assert.equal(/memo\(function AlbumView/.test(albumSrc), true);
});

test('P3-D: Image cache revokes Blob URLs cleanly & Cloudinary responsive srcSet preserves full URL', () => {
  clearBlobUrlCache();
  assert.equal(getBlobUrlCacheSize(), 0);
  revokeCachedMediaUrl('https://example.com/nonexistent.jpg');
  assert.equal(getBlobUrlCacheSize(), 0);

  const raw = 'https://res.cloudinary.com/demo/image/upload/v123/couple/photo.jpg';
  const thumb = getCloudinaryThumbUrl(raw, 440);
  const srcSet = getCloudinarySrcSet(raw);
  assert.ok(thumb.includes('/image/upload/w_440,c_fill,q_auto,f_auto/'));
  assert.ok(srcSet.includes('360w') && srcSet.includes('560w') && srcSet.includes('840w'));
  assert.equal(getCloudinaryThumbUrl('/local.jpg', 440), '/local.jpg');
});

test('P3-E/G: High-frequency signals skip legacy dual-write & Sentry is dynamically deferred', () => {
  const fsSrc = readSrc('src/services/firestore.js');
  const monSrc = readSrc('src/utils/monitoring.js');

  // High-frequency functions should not call mirrorSignalToLegacy
  const typingBlock = fsSrc.slice(
    fsSrc.indexOf('export async function updatePartnerTyping'),
    fsSrc.indexOf('export async function updatePartnerProfile')
  );
  const presenceBlock = fsSrc.slice(
    fsSrc.indexOf('export async function updatePartnerPresence'),
    fsSrc.indexOf('export async function updatePartnerDeviceStatus')
  );
  const statusBlock = fsSrc.slice(
    fsSrc.indexOf('export async function updatePartnerDeviceStatus'),
    fsSrc.indexOf('export async function updatePartnerActivity')
  );

  assert.equal(/mirrorSignalToLegacy/.test(typingBlock), false);
  assert.equal(/mirrorSignalToLegacy/.test(presenceBlock), false);
  assert.equal(/mirrorSignalToLegacy/.test(statusBlock), false);

  assert.equal(/^import .* from '@sentry\/react'/m.test(monSrc), false, 'Sentry must not be eagerly imported');
  assert.equal(/import\('@sentry\/react'\)/.test(monSrc), true);
});

test('P3-F: Android SQLite uses ExecutorService, MainActivity guards restart & Widget recycles bitmaps', () => {
  const sqliteJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuSqlitePlugin.java');
  const mainJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/MainActivity.java');
  const widgetJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuWidgetStore.java');
  const syncJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java');

  assert.equal(/Executors\.newSingleThreadExecutor\(\)/.test(sqliteJava), true);
  assert.equal(/if \(!PartnerSyncService\.isRunning\(\)\)/.test(mainJava), true);
  assert.equal(/raw\.recycle\(\)/.test(widgetJava), true);
  assert.equal(/long baseDelay = interactive \? 15L : 45L;/.test(syncJava), true);
});

test('P3-H: Chat windowing, offline 150-op stress + coalescing, jittered backoff & privacy telemetry work end-to-end', async () => {
  const whisperSrc = readSrc('src/components/WhisperChatModal.jsx');
  assert.equal(/visibleLimit,\s*setVisibleLimit\]\s*=\s*useState\(80\)/.test(whisperSrc), true);

  // Jittered backoff stays within 0.5x..1.0x bounds
  const low = calculateBackoffMs(2, { baseMs: 1000, maxMs: 60000, rng: () => 0 });
  const high = calculateBackoffMs(2, { baseMs: 1000, maxMs: 60000, rng: () => 0.9999 });
  assert.equal(low, 1000);
  assert.ok(high >= 1900 && high <= 2000);

  // Offline stress: 100 messages + 50 coalesced mood updates -> 101 queued ops total
  LocalDatabase.setAdapter(new MemoryDatabaseAdapter());
  SyncEngine.stop();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  for (let i = 0; i < 100; i++) {
    await MessagingEngine.sendMessage({ senderId: i % 2 === 0 ? 'anuj' : 'anvesha', text: `Stress #${i}` });
  }
  for (let i = 0; i < 50; i++) {
    await SyncEngine.executeLocalFirst({
      type: OPS.MOOD_UPDATE,
      entityType: 'mood',
      entityId: 'mood_anuj',
      payload: { who: 'anuj', mood: `Mood ${i}` }
    });
  }
  const queued = await SyncQueue.getAll();
  assert.equal(queued.length, 101);

  // Monitoring telemetry updates & respects disable toggle
  setMonitoringEnabled(true);
  assert.equal(isMonitoringEnabled(), true);
  recordScreenTransition('album', 14);
  recordImageCacheEvent({ hit: true, durationMs: 6 });
  recordSyncTelemetry({ durationMs: 42, success: true });
  const snap = getPerfMetricsSnapshot();
  assert.equal(snap.lastTransitionTab, 'album');
  assert.equal(snap.lastTransitionMs, 14);
  assert.ok(snap.imageCacheHits >= 1);
  assert.ok(snap.syncAvgMs >= 0);

  setMonitoringEnabled(false);
  recordScreenTransition('study', 99);
  assert.equal(getPerfMetricsSnapshot().lastTransitionTab, 'album');
  setMonitoringEnabled(true);
});
