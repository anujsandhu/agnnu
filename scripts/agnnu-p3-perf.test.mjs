import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  BEAUTY_FILTERS,
  buildEditCssFilter,
  getBeautyFilterById,
  getBeautyPreviewStyle
} from '../src/utils/photoFilters.js';
import {
  clearBlobUrlCache,
  getBlobUrlCacheSize,
  acquireCachedMediaUrl,
  revokeCachedMediaUrl
} from '../src/utils/imageCache.js';
import {
  clearPoisonedPartnerTelemetry,
  filterCurrentDailyQuestionEntries,
  mergeCoupleState,
  mergeDailyAnswers,
  saveDailyAnswer
} from '../src/services/firestore.js';
import {
  buildOwnedTelemetryPayload,
  isPoisonedPartnerEntry,
  resolveSafePartnerLocation,
  shouldClearPoisonedPartnerEntry
} from '../src/utils/locationOwnership.js';
import { getIstDateKey } from '../src/utils/istTime.js';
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
  assert.equal(/resizeObserver\?\.disconnect\(\)/.test(portraitSrc)
    && /intersectionObserver\?\.disconnect\(\)/.test(portraitSrc)
    && /removeEventListener\('resize'/.test(portraitSrc), true);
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
  assert.equal(/onCoupleSnapshot\(\s*doc\(db, \.\.\.COUPLE_DOC_PATH\)/.test(fsSrc), true);
  assert.equal(/onCoupleSnapshot\(\s*doc\(db, \.\.\.COUPLE_SIGNAL_DOC_PATH\)/.test(fsSrc), true);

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
  assert.equal(/URL\.revokeObjectURL\(url\)/.test(imgSrc), true);
  assert.equal(await acquireCachedMediaUrl('https://non-idb.example/photo.jpg'), null);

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

test('Lightboxes portal cleanly, Study cards carry CardArtwork without boxed icons, and background location + battery permissions are enforced', async () => {
  const manifestXml = readSrc('android/app/src/main/AndroidManifest.xml');
  const pluginJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java');
  const notifSrc = readSrc('src/utils/notifications.js');
  const gateSrc = readSrc('src/components/PermissionGateModal.jsx');
  const appSrc = readSrc('src/App.jsx');
  const albumSrc = readSrc('src/components/AlbumView.jsx');
  const dailySrc = readSrc('src/components/DailyCheckinView.jsx');
  const studySrc = readSrc('src/components/StudyTabView.jsx');
  const focusSrc = readSrc('src/components/study/FocusTimerCard.jsx');
  const musicSrc = readSrc('src/components/StudyMusicPlayer.jsx');
  const heatSrc = readSrc('src/components/StudyHeatmap.jsx');
  const quizHubSrc = readSrc('src/components/PartnerQuizHub.jsx');
  const coupleSrc = readSrc('src/components/CoupleSpaceView.jsx');

  // Mandatory Allow-all-the-time location & phone battery info permissions
  assert.equal(/ACCESS_BACKGROUND_LOCATION/.test(manifestXml), true);
  assert.equal(/AgnnuBootReceiver/.test(manifestXml) && /BOOT_COMPLETED/.test(manifestXml), true);
  assert.equal(/alias\s*=\s*"locationBackground"/.test(pluginJava), true);
  assert.equal(/BATTERY_PROPERTY_CAPACITY/.test(pluginJava), true);
  assert.equal(/locationBackground/.test(pluginJava) && /battery/.test(pluginJava), true);
  const workerJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuSyncWorker.java');
  const serviceJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java');
  const authJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuFirebaseAuthClient.java');
  assert.equal(/pushDeviceStatusSnapshot/.test(workerJava) && /pushLocationSnapshot/.test(workerJava), true);
  assert.equal(/sendFirestorePatchWithAuthRetry/.test(serviceJava) && /onTaskRemoved/.test(serviceJava), true);
  assert.equal(/forceRefreshIdToken/.test(authJava), true);
  assert.equal(/requestBackgroundLocationPermission/.test(notifSrc) && /requestBatteryUnrestrictedPermission/.test(notifSrc), true);
  assert.equal(/createPortal/.test(gateSrc) && /locationBackground/.test(gateSrc) && /battery/.test(gateSrc), true);
  assert.equal(/locationBackground/.test(appSrc) && /permStatus\.battery/.test(appSrc), true);

  // Album photos open in the portaled viewer while Living Portrait stays inline.
  assert.equal(/createPortal\([\s\S]*z-\[110\]/.test(albumSrc), true);
  assert.equal(/Stored locally|Synced with cloud/.test(albumSrc) && !/opacity-25/.test(albumSrc), true);
  assert.equal(/Rotate \+90°/.test(albumSrc) && /Save HD photo/.test(albumSrc) && /Edit photo/.test(albumSrc), true);
  assert.equal(buildEditCssFilter({ brightness: 110, contrast: 105, saturate: 120, warmth: 10 }).includes('brightness'), true);
  assert.equal(/createPortal\([\s\S]*z-\[110\]/.test(dailySrc), true);
  assert.equal(/className="album-living-portrait"/.test(albumSrc) && /<PortraitCanvas/.test(albumSrc), true);
  assert.equal(!/onPlayPortrait|Open Living Portrait/.test(albumSrc) && !/handleChangeHomeMode|<PortraitCanvas/.test(appSrc), true);

  // Study cards have CardArtwork backgrounds and unboxed larger icons
  for (const src of [focusSrc, musicSrc, heatSrc, quizHubSrc, studySrc]) {
    assert.equal(/<CardArtwork\s+src="\/us-cards\//.test(src), true);
    assert.equal(/bg-\[var\(--accent-tint\)\]/.test(src.match(/<StudyIcon[^>]*>/)?.[0] || ''), false);
  }
  assert.equal(/className="h-10 w-10 shrink-0"/.test(focusSrc), true);
  assert.equal(/className="h-10 w-10 shrink-0"/.test(musicSrc), true);
  assert.equal(/className="h-10 w-10 shrink-0"/.test(heatSrc), true);
  assert.equal(/className="h-10 w-10 shrink-0"/.test(quizHubSrc), true);

  // Daily question enforces 1 msg/day and auto-clears stale IST days
  const todayKey = getIstDateKey();
  const staleKey = todayKey === '2026-12-03' ? '2026-12-02' : '2026-12-03';
  const merged = mergeCoupleState(
    {
      dailyAnswers: { [staleKey]: { anuj: 'Yesterday msg' }, [todayKey]: { anuj: 'Today msg' } },
      customQuestions: { [staleKey]: 'Old Q', [todayKey]: 'Today Q' }
    },
    {}
  );
  assert.deepEqual(Object.keys(merged.dailyAnswers), [todayKey]);
  assert.deepEqual(Object.keys(merged.customQuestions), [todayKey]);
  assert.deepEqual(filterCurrentDailyQuestionEntries({ [staleKey]: 'x' }, todayKey), {});
  assert.deepEqual(mergeDailyAnswers({ [staleKey]: { anuj: 'old' } }, {}, todayKey), {});

  const prevLs = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  try {
    const first = await saveDailyAnswer(todayKey, 'anuj', 'First note today');
    const second = await saveDailyAnswer(todayKey, 'anuj', 'Second try same day');
    assert.equal(first.saved, true);
    assert.equal(first.alreadyAnswered, false);
    assert.equal(second.saved, false);
    assert.equal(second.alreadyAnswered, true);
  } finally {
    globalThis.localStorage = prevLs;
  }
  assert.match(coupleSrc, /Next question pending/);
});

test('Location ownership guards prevent cross-profile GPS leaks and purge poisoned partner telemetry', async () => {
  // 1. Attribution + poisoning detection
  const myLoc = buildOwnedTelemetryPayload(
    { lat: 28.6139, lng: 77.209, updatedAt: 1000 },
    { ownerRole: 'anuj', deviceId: 'dev-anuj', uid: 'uid-anuj' }
  );
  assert.equal(myLoc.ownerRole, 'anuj');
  assert.equal(myLoc.deviceId, 'dev-anuj');
  assert.equal(myLoc.uid, 'uid-anuj');

  // Same-device or same-ownerRole or same-uid partner entry is rejected
  assert.equal(
    isPoisonedPartnerEntry({ lat: 28.6139, lng: 77.209, deviceId: 'dev-anuj' }, { myRole: 'anuj', myDeviceId: 'dev-anuj' }),
    true
  );
  assert.equal(
    isPoisonedPartnerEntry({ lat: 28.6139, lng: 77.209, ownerRole: 'anuj' }, { myRole: 'anuj', myDeviceId: 'dev-other' }),
    true
  );
  assert.equal(
    resolveSafePartnerLocation({ lat: 28.6139, lng: 77.209, deviceId: 'dev-anuj' }, { myRole: 'anuj', myDeviceId: 'dev-anuj' }),
    null
  );

  // Real partner device location is preserved
  const herLoc = { lat: 19.076, lng: 72.8777, updatedAt: 2000, ownerRole: 'anvesha', deviceId: 'dev-anvesha' };
  assert.deepEqual(
    resolveSafePartnerLocation(herLoc, { myRole: 'anuj', myDeviceId: 'dev-anuj', myUid: 'uid-anuj' }),
    herLoc
  );

  // Legacy untagged entry cleared only when role mismatch / same-device presence recovery occurred
  assert.equal(
    shouldClearPoisonedPartnerEntry({ lat: 28.6, lng: 77.2, updatedAt: 100 }, { myRole: 'anuj', myDeviceId: 'dev-anuj', recoveredRoleMismatch: false }),
    false
  );
  assert.equal(
    shouldClearPoisonedPartnerEntry({ lat: 28.6, lng: 77.2, updatedAt: 100 }, { myRole: 'anuj', myDeviceId: 'dev-anuj', recoveredRoleMismatch: true }),
    true
  );
  assert.equal(
    shouldClearPoisonedPartnerEntry(herLoc, { myRole: 'anuj', myDeviceId: 'dev-anuj', recoveredRoleMismatch: true }),
    false
  );

  // 2. Local cache cleanup when recovering from switched profile
  const prevLs = globalThis.localStorage;
  const mem = new Map();
  mem.set(
    'anvesha_couple_state_v1',
    JSON.stringify({
      locations: {
        anuj: { lat: 28.6, lng: 77.2, updatedAt: 100 },
        anvesha: { lat: 28.6, lng: 77.2, updatedAt: 200 }
      },
      presence: {
        anuj: { deviceId: 'dev-anuj', online: true, lastSeenAt: 100 },
        anvesha: { deviceId: 'dev-anuj', online: true, lastSeenAt: 200 }
      },
      deviceStatus: {
        anuj: { batteryPct: 80, updatedAt: 100 },
        anvesha: { batteryPct: 80, updatedAt: 200 }
      }
    })
  );
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  try {
    const cleaned = await clearPoisonedPartnerTelemetry('anvesha', {
      myRole: 'anuj',
      myDeviceId: 'dev-anuj',
      recoveredRoleMismatch: true
    });
    assert.equal(cleaned, true);
    const updated = JSON.parse(mem.get('anvesha_couple_state_v1'));
    assert.equal(updated.locations.anvesha, null);
    assert.equal(updated.presence.anvesha, null);
    assert.equal(updated.deviceStatus.anvesha, null);
    assert.equal(updated.locations.anuj.lat, 28.6);
  } finally {
    globalThis.localStorage = prevLs;
  }

  // 3. Static verification across React + Android native layers
  const appSrc = readSrc('src/App.jsx');
  const fsSrc = readSrc('src/services/firestore.js');
  const coupleSrc = readSrc('src/components/CoupleSpaceView.jsx');
  const pickerSrc = readSrc('src/components/IdentityPickerModal.jsx');
  const syncJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java');
  const pluginJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java');
  const widgetJava = readSrc('android/app/src/main/java/com/anvesha/iloveyou/AgnnuWidgetStore.java');

  assert.equal(/clearPoisonedPartnerTelemetry/.test(appSrc) && /lockedRole/.test(appSrc), true);
  assert.equal(/isWrongPairedSlot/.test(fsSrc) && /deleteField/.test(fsSrc), true);
  assert.equal(/resolveSafePartnerLocation/.test(coupleSrc), true);
  assert.equal(/lockedRole/.test(pickerSrc) && /isLockedOther/.test(pickerSrc), true);
  assert.equal(/resolveEffectiveMe/.test(syncJava) && /ownerRole/.test(syncJava) && /identityChanged/.test(syncJava), true);
  assert.equal(/ownerRole/.test(pluginJava) && /identityChanged/.test(pluginJava), true);
  assert.equal(/isPoisonedEntry/.test(widgetJava) && /clearDistanceOnIdentityChange/.test(widgetJava), true);

  // 4. Role-mismatched failed SyncQueue ops from an old profile switch are purged cleanly
  LocalDatabase.setAdapter(new MemoryDatabaseAdapter());
  await SyncQueue.enqueue({
    opId: 'op-wrong-receipt',
    type: OPS.MESSAGE_RECEIPT,
    entityType: 'deliveryReceipt',
    entityId: 'm1_anvesha',
    payload: { messageId: 'm1', recipientId: 'anvesha', status: 'READ' }
  });
  const wrongMsgOp = await SyncQueue.enqueue({
    opId: 'op-wrong-msg',
    type: OPS.MESSAGE_SEND,
    entityType: 'message',
    entityId: 'm2',
    payload: { messageId: 'm2', senderId: 'anvesha', text: 'wrong slot' }
  });
  await SyncQueue.markFailed(wrongMsgOp.opId, { attempts: 1, errorMessage: 'This message belongs to the other paired profile.' });
  await SyncQueue.enqueue({
    opId: 'op-valid-msg',
    type: OPS.MESSAGE_SEND,
    entityType: 'message',
    entityId: 'm3',
    payload: { messageId: 'm3', senderId: 'anuj', text: 'valid msg' }
  });
  const purged = await SyncQueue.purgeIncompatibleRoleOperations('anuj');
  assert.equal(purged, 1);
  const remaining = await SyncQueue.getAll();
  assert.equal(remaining.length, 2);
  assert.ok(remaining.some(row => row.opId === 'op-wrong-msg' && row.status === 'FAILED'));
  assert.ok(remaining.some(row => row.opId === 'op-valid-msg'));

  // 5. Auth configuration-not-found falls back cleanly when Firestore is directly accessible
  const engineSrc = readSrc('src/services/offline/SyncEngine.js');
  assert.equal(/legacyOpen:\s*true/.test(fsSrc), true);
  assert.equal(/access\?\.role && p\.senderId !== access\.role/.test(engineSrc), true);
});
