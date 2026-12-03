import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  BEAUTY_FILTERS,
  getBeautyFilterById,
  getBeautyPreviewStyle
} from '../src/utils/photoFilters.js';
import {
  clearBlobUrlCache,
  getBlobUrlCacheSize,
  getCachedMediaUrl,
  revokeCachedMediaUrl
} from '../src/utils/imageCache.js';
import { mergeCoupleState } from '../src/services/firestore.js';
import { getCloudinarySrcSet, getCloudinaryThumbUrl } from '../src/services/cloudinary.js';
import {
  getPerfMetricsSnapshot,
  initMonitoring,
  isMonitoringEnabled,
  recordImageCacheEvent,
  recordScreenTransition,
  recordSyncTelemetry,
  setMonitoringEnabled
} from '../src/utils/monitoring.js';
import {
  AttachmentQueue,
  CONNECTION_STATE,
  LocalDatabase,
  MemoryDatabaseAdapter,
  MessagingEngine,
  NetworkMonitor,
  OPS,
  QUEUE_STATUS,
  SyncEngine,
  SyncQueue
} from '../src/services/offline/index.js';
import { calculateBackoffMs, evaluateFailure } from '../src/services/offline/RetryManager.js';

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

test('P3.1-A/B/C: StudyTabView preloaded & memoized, listeners/timers cleaned up & monitoring init is idempotent', () => {
  const appSrc = readSrc('src/App.jsx');
  const studySrc = readSrc('src/components/StudyTabView.jsx');
  const whisperSrc = readSrc('src/components/WhisperChatModal.jsx');
  const portraitSrc = readSrc('src/components/PortraitCanvas.jsx');
  const profileSrc = readSrc('src/components/ProfileSettingsView.jsx');
  const monSrc = readSrc('src/utils/monitoring.js');

  assert.equal(/scheduleIdle[\s\S]*import\('\.\/components\/StudyTabView\.jsx'\)/.test(appSrc), true);
  assert.equal(/memo\(function StudyTabView/.test(studySrc), true);
  assert.equal(/burstTimerRef\.current/.test(whisperSrc) && /tapTimerRef\.current/.test(whisperSrc), true);
  assert.equal(/observer\?\.disconnect\(\)/.test(portraitSrc) && /removeEventListener\('resize'/.test(portraitSrc), true);
  assert.equal(/lazy\(\(\)\s*=>\s*import\('\.\/CameraCaptureModal\.jsx'\)\)/.test(profileSrc), true);

  // Repeated initMonitoring stays safe & idempotent without network calls when DSN is absent
  initMonitoring();
  initMonitoring();
  assert.equal(/extra\.email/.test(monSrc) && /extra\.pinHash/.test(monSrc), true);
});

test('P3.1-D: Firestore legacy compatibility & Android coupleSignals consumers remain safe', () => {
  const fsSrc = readSrc('src/services/firestore.js');
  const syncJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java');
  const widgetJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuCoupleWidgetProvider.java');
  const workerJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuSyncWorker.java');

  // subscribeCoupleState listens to BOTH legacy coupleLive & new coupleSignals
  assert.equal(/onSnapshot\(\s*doc\(db, \.\.\.COUPLE_DOC_PATH\)/.test(fsSrc), true);
  assert.equal(/onSnapshot\(\s*doc\(db, \.\.\.COUPLE_SIGNAL_DOC_PATH\)/.test(fsSrc), true);

  // All 3 Android native background/widget components consume coupleSignals directly
  assert.equal(/documents\/appSettings\/coupleSignals/.test(syncJava), true);
  assert.equal(/documents\/appSettings\/coupleSignals/.test(widgetJava), true);
  assert.equal(/documents\/appSettings\/coupleSignals/.test(workerJava), true);
  assert.equal(/documents\/appSettings\/coupleLive/.test(syncJava), false);

  // mergeCoupleState resolves newer timestamps regardless of whether writer updated coupleLive or coupleSignals
  const merged = mergeCoupleState(
    {
      locations: { anuj: { lat: 28.5, lng: 77.1, updatedAt: 200 } },
      presence: { anuj: { online: true, lastSeenAt: 100 } }
    },
    {
      locations: { anuj: { lat: 28.6, lng: 77.2, updatedAt: 150 }, anvesha: { lat: 28.7, lng: 77.3, updatedAt: 300 } },
      presence: { anuj: { online: false, lastSeenAt: 250 } }
    }
  );
  assert.equal(merged.locations.anuj.updatedAt, 200);
  assert.equal(merged.locations.anvesha.updatedAt, 300);
  assert.equal(merged.presence.anuj.online, false);
});

test('P3.1-D/G: Image cache shares IDB connection & revokes LRU Blob URLs cleanly; weak-network backoff & recovery', async () => {
  const imgSrc = readSrc('src/utils/imageCache.js');
  assert.equal(/cachedDbPromise/.test(imgSrc), true);
  assert.equal(/MAX_MEMORY_BLOB_URLS = 48/.test(imgSrc), true);
  assert.equal(/URL\.revokeObjectURL\?\.\(oldestVal\)/.test(imgSrc), true);
  assert.equal(await getCachedMediaUrl('https://non-idb.example/photo.jpg'), null);

  // Weak-network & offline recovery simulation
  LocalDatabase.setAdapter(new MemoryDatabaseAdapter());
  SyncEngine.stop();
  SyncEngine.clearExecutors();

  // 1. Offline queuing with attachment + message + duplicate drain suppression
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  const att = await AttachmentQueue.saveLocalAttachment({
    localDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    entityType: 'message',
    entityId: 'msg-offline-1',
    ownerId: 'anuj'
  });
  const sent = await MessagingEngine.sendMessage({
    senderId: 'anuj',
    text: 'Weak network test',
    attachmentIds: [att.attachmentId]
  });
  assert.ok(sent.messageId);

  // Simulate transient DNS/timeout error -> bounded RETRY_WAIT
  const retryOutcome = evaluateFailure(new Error('DNS_PROBE_FINISHED_NO_INTERNET'), 0, { baseMs: 10, maxMs: 40 });
  assert.equal(retryOutcome.fatal, false);
  assert.equal(retryOutcome.attempts, 1);

  // Bounded attempts prevent infinite retry loops and never erase local data
  const maxOutcome = evaluateFailure(new Error('503 Service Unavailable'), 7);
  assert.equal(maxOutcome.fatal, true);
  assert.equal(maxOutcome.attempts, 8);

  // Concurrent drainQueue calls coalesce into single delivery without duplicates
  let deliveries = 0;
  SyncEngine.registerExecutor(OPS.MESSAGE_SEND, async () => {
    await new Promise((r) => setTimeout(r, 15));
    deliveries += 1;
  });
  AttachmentQueue.setHandlers({
    upload: async () => ({ secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/ok.jpg', publicId: 'ok' })
  });

  // Simulate background kill while IN_FLIGHT -> reboot recovery
  const queuedBefore = await SyncQueue.getAll();
  assert.equal(queuedBefore.length, 1);
  await SyncQueue.markInFlight(queuedBefore[0].opId);
  const recovered = await SyncQueue.recoverInterrupted();
  assert.equal(recovered, 1);

  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  await Promise.all([SyncEngine.drainQueue(), SyncEngine.drainQueue(), SyncEngine.drainQueue()]);
  assert.equal(deliveries, 1);

  const remaining = await SyncQueue.getAll();
  assert.equal(remaining.length, 0);
  const storedMsg = await LocalDatabase.get('messages', sent.messageId);
  assert.equal(storedMsg.text, 'Weak network test');
  assert.notEqual(storedMsg.deliveryStatus, QUEUE_STATUS.FAILED);
  SyncEngine.clearExecutors();
});

test('Album HD upload, Snapchat beauty filters & native MediaStore download stay wired cleanly', () => {
  assert.ok(BEAUTY_FILTERS.length >= 8);
  assert.equal(getBeautyFilterById('soft_skin').label, 'Soft Skin');
  const style = getBeautyPreviewStyle('peach', 1);
  assert.ok(style.filter.includes('saturate') && style.tintColor.includes('rgba'));

  const appSrc = readSrc('src/App.jsx');
  const camSrc = readSrc('src/components/CameraCaptureModal.jsx');
  const albumSrc = readSrc('src/components/AlbumView.jsx');
  const pluginJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java');

  assert.equal(/maxDim:\s*2560/.test(appSrc) && /quality:\s*0\.95/.test(appSrc), true);
  assert.equal(/renderStyledPhotoFile/.test(camSrc), true);
  assert.equal(/saveAlbumImageToDevice/.test(albumSrc), true);
  assert.equal(/public void saveImageToGallery/.test(pluginJava), true);
});
