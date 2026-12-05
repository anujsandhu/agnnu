import { buildProfileInviteUrl, resolveAppApiUrl } from '../src/services/appApi.js';
import { getDailyPhoto } from '../src/utils/dailyPhoto.js';
import { describeDailyWeather } from '../src/services/dailyWeather.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import {
  normalizeNotificationTarget,
  targetForLocalNotification,
  targetForPhotoActivity,
  targetForTyping
} from '../src/utils/notificationTargets.js';

import {
  COLOR_TOKENS,
  GESTURE_THRESHOLDS,
  SPRING_CONFIGS
} from '../src/config/designTokens.js';
import {
  addLoveNote,
  clearWhisperChat,
  deleteBucketItem,
  detectDeviceBindingFromState,
  getCachedBucketList,
  getCachedCoupleState,
  getCachedLoveNotes,
  mergeCoupleState,
  mergeWhisperHistory,
  saveDailyAnswer,
  saveSecretWhisper,
  saveSongOfTheDay,
  saveWhisperReaction,
  sendAiFlirtNotification,
  sendCouplePing,
  subscribeCoupleState,
  updateChatRetentionDays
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
  generateAiCringeFlirtNotification,
  getCachedDailyQuestion,
  getCachedHeroLine,
  getOrCreateDailyHeroLine,
  pickDeviceTriggerContext,
  setCachedHeroLine
} from '../src/services/groq.js';
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  getNextOccurrenceDate
} from '../src/utils/calendarIntegration.js';
import {
  createStudyChallenge,
  savePartnerStudyProgress,
  savePartnerStudySubjects,
  submitStudyChallengeResult
} from '../src/services/firestore.js';
import {
  generateStudyQuickQuiz
} from '../src/services/groq.js';
import {
  buildStudyHeatmapWeeks,
  computeStudyStats,
  getBackgroundMeta,
  getRecommendedQuizzesForPerson,
  hasSeenStudyFeatureTour,
  loadStudyData,
  markStudyFeatureTourSeen,
  sanitizeSubjectList
} from '../src/utils/studyStorage.js';
import {
  parseYoutubeVideoId
} from '../src/utils/youtube.js';
import { getIstDateKey } from '../src/utils/istTime.js';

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
  const todayKey = getIstDateKey();
  const merged = mergeCoupleState(
    {
      dailyAnswers: { [todayKey]: { anuj: 'Legacy phone answer' }, '2025-01-01': { anuj: 'Stale day' } },
      secretWhisper: { from: 'anuj', text: 'Legacy whisper', createdAt: 100 }
    },
    {
      dailyAnswers: { [todayKey]: { anvesha: 'V4 phone answer' } },
      secretWhisper: { from: 'anvesha', text: 'New whisper', at: 250, createdAt: 250 }
    }
  );
  assert.equal(merged.dailyAnswers[todayKey].anuj, 'Legacy phone answer');
  assert.equal(merged.dailyAnswers[todayKey].anvesha, 'V4 phone answer');
  assert.equal(merged.dailyAnswers['2025-01-01'], undefined);
  assert.equal(merged.secretWhisper.text, 'New whisper');
});

test('daily answers reflect immediately and keep the first answer for each partner', async () => {
  installMockBrowserStorage();
  const dayKey = getIstDateKey();
  let state;
  const stop = subscribeCoupleState((next) => { state = next; });
  try {
    const pending = saveDailyAnswer(dayKey, 'anuj', '  A walk together  ');
    assert.equal(state.dailyAnswers[dayKey].anuj, 'A walk together');
    assert.deepEqual(await pending, { saved: true, alreadyAnswered: false, answer: 'A walk together' });
    assert.deepEqual(await saveDailyAnswer(dayKey, 'anuj', 'Replacement'), {
      saved: false, alreadyAnswered: true, answer: 'A walk together'
    });
    await saveDailyAnswer(dayKey, 'anvesha', 'Our call');
    assert.deepEqual(getCachedCoupleState().dailyAnswers[dayKey], {
      anuj: 'A walk together', anvesha: 'Our call'
    });
  } finally {
    stop();
  }
});

test('Daily Moments retains both answers and their question across IST rollover and reload', async () => {
  installMockBrowserStorage();
  const today = getIstDateKey();
  const yesterday = getIstDateKey(Date.now() - 86_400_000);
  await saveDailyAnswer(yesterday, 'anuj', 'Our walk', 'What made you smile?');
  await saveDailyAnswer(yesterday, 'anvesha', 'Our call', 'A later prompt must not replace it');
  const reopened = getCachedCoupleState();
  assert.deepEqual(reopened.dailyAnswers, {});
  assert.deepEqual(reopened.dailyMomentHistory[yesterday], {
    question: 'What made you smile?', anuj: 'Our walk', anvesha: 'Our call'
  });
  await saveDailyAnswer(today, 'anuj', 'A quiet morning', 'What felt peaceful?');
  const next = getCachedCoupleState();
  assert.equal(next.dailyMomentHistory[today].question, 'What felt peaceful?');
  assert.equal(next.dailyMomentHistory[yesterday].anvesha, 'Our call');
});

test('quick pings reach the local signal subscriber with their configured text', async () => {
  installMockBrowserStorage();
  let state;
  const stop = subscribeCoupleState((next) => { state = next; });
  try {
    const pending = sendCouplePing('anuj', 'Miss you 🤍', { target: 'connection' });
    assert.equal(state.lastPing.kind, 'Miss you 🤍');
    assert.equal(state.lastPing.destination.target, 'connection');
    assert.equal((await pending).id, state.lastPing.destination.pingId);
  } finally {
    stop();
  }
});

test('Connection keeps the latest quick message from each partner across reloads', async () => {
  installMockBrowserStorage();
  await sendCouplePing('anuj', 'Hug 🫂');
  await sendCouplePing('anvesha', 'Miss you 🤍', { target: 'connection' });
  await sendCouplePing('anuj', 'Call me when free', { target: 'connection' });
  await sendCouplePing('anvesha', 'Coming ✓', { target: 'signal' });

  const state = getCachedCoupleState();
  assert.equal(state.connectionMessages.anuj.kind, 'Call me when free');
  assert.equal(state.connectionMessages.anvesha.kind, 'Miss you 🤍');
  assert.equal(state.lastPing.kind, 'Coming ✓');
  const legacy = { lastPing: { from: 'anvesha', kind: 'Hug 🫂', at: 20 } };
  const newer = { connectionMessages: { anuj: { from: 'anuj', kind: 'Call me', at: 25 } } };
  assert.equal(mergeCoupleState(legacy, newer).connectionMessages.anvesha.kind, 'Hug 🫂');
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

test('Soundtrack merges each partner independently and keeps songs from older builds', () => {
  const olderAnuj = { url: 'https://example.com/older', addedBy: 'anuj', updatedAt: 100 };
  const newerAnuj = { url: 'https://example.com/newer', addedBy: 'anuj', updatedAt: 300 };
  const anveshaSong = { url: 'https://example.com/partner', addedBy: 'anvesha', updatedAt: 200 };
  const live = { songOfTheDay: anveshaSong, songsByPartner: { anuj: newerAnuj } };
  const signals = { songOfTheDay: olderAnuj, songsByPartner: { anuj: olderAnuj } };

  assert.deepEqual(mergeCoupleState(live, signals).songsByPartner, { anuj: newerAnuj, anvesha: anveshaSong });
  assert.deepEqual(mergeCoupleState({ songOfTheDay: anveshaSong }).songsByPartner, { anuj: null, anvesha: anveshaSong });

  const recentLegacy = { ...olderAnuj, updatedAt: 400 };
  assert.deepEqual(mergeCoupleState(live, { songOfTheDay: recentLegacy }).songsByPartner, {
    anuj: recentLegacy,
    anvesha: anveshaSong
  });
});

test('Saving and changing your Soundtrack leaves your partner’s song intact', async () => {
  const store = installMockBrowserStorage();
  const legacySong = { url: 'https://example.com/previous', addedBy: 'anuj', updatedAt: 1 };
  store.set('anvesha_couple_state_v1', JSON.stringify({ songOfTheDay: legacySong }));

  const firstShare = await saveSongOfTheDay('anvesha', { url: 'https://example.com/first', title: 'First' });
  assert.deepEqual(getCachedCoupleState().songsByPartner, { anuj: legacySong, anvesha: firstShare });
  const replacement = await saveSongOfTheDay('anvesha', { url: 'https://example.com/replacement', title: 'Second' });

  assert.deepEqual(getCachedCoupleState().songsByPartner, { anuj: legacySong, anvesha: replacement });
  assert.deepEqual(getCachedCoupleState().songOfTheDay, replacement);
  assert.equal(await saveSongOfTheDay('unknown', { url: 'https://example.com/rejected' }), null);
  assert.deepEqual(getCachedCoupleState().songsByPartner, { anuj: legacySong, anvesha: replacement });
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

test('mergeWhisperHistory merges live, signal, and legacy secretWhisper chronologically and drops w-default', () => {
  const history = mergeWhisperHistory(
    {
      secretWhisper: { id: 'w-default', from: 'anuj', text: 'Default', createdAt: 10 },
      whisperHistory: [
        { id: 'w-1', from: 'anuj', text: 'First', at: 100 },
        { id: 'w-3', from: 'anvesha', text: 'Third', at: 300 }
      ]
    },
    {
      secretWhisper: { id: 'w-2', from: 'anvesha', text: 'Second', at: 200 },
      whisperHistory: [
        { id: 'w-4', from: 'anuj', text: 'Fourth', at: 400 },
        { id: 'w-5', from: 'anvesha', text: 'Fifth', at: 500 },
        { id: 'w-6', from: 'anuj', text: 'Sixth', at: 600 }
      ]
    }
  );
  assert.equal(history.length, 6);
  assert.deepEqual(history.map((w) => w.id), ['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6']);
  assert.deepEqual(history.slice(-5).map((w) => w.text), ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth']);

  const merged = mergeCoupleState(
    { whisperHistory: [{ id: 'w-1', from: 'anuj', text: 'Hey', at: 100 }] },
    { secretWhisper: { id: 'w-2', from: 'anvesha', text: 'Miss u', at: 200 } }
  );
  assert.equal(merged.secretWhisper.text, 'Miss u');
  assert.equal(merged.whisperHistory.length, 2);
});

test('saveSecretWhisper persists 24h multi-turn whisper chat history and prunes stale days', async () => {
  installMockBrowserStorage();
  const staleAt = Date.now() - 26 * 60 * 60 * 1000;
  const freshYesterdayAt = Date.now() - 2 * 60 * 60 * 1000;
  const w1 = await saveSecretWhisper('anuj', 'Thinking about you', [
    { id: 'w-stale', from: 'anuj', text: 'Two days ago', at: staleAt },
    { id: 'w-2h', from: 'anvesha', text: 'Earlier today', at: freshYesterdayAt }
  ]);
  const w2 = await saveSecretWhisper('anvesha', 'Missing you more');
  const w3 = await saveSecretWhisper('anuj', 'Call soon?');
  assert.ok(w1 && w2 && w3);
  const raw = JSON.parse(globalThis.localStorage.getItem('anvesha_couple_state_v1'));
  assert.equal(raw.secretWhisper.text, 'Call soon?');
  assert.equal(raw.whisperHistory.length, 4);
  assert.equal(raw.whisperHistory.some((w) => w.id === 'w-stale'), false);
  assert.deepEqual(raw.whisperHistory.map((w) => w.from), ['anvesha', 'anuj', 'anvesha', 'anuj']);
  assert.deepEqual(raw.whisperHistory.map((w) => w.text), [
    'Earlier today',
    'Thinking about you',
    'Missing you more',
    'Call soon?'
  ]);
});

test('addLoveNote preserves notes from both Anuj and Anvesha simultaneously', async () => {
  installMockBrowserStorage();
  const n1 = await addLoveNote('Proud of you today', 'anuj', { title: 'Morning' });
  const n2 = await addLoveNote('Missing you too', 'anvesha', { title: 'Evening' });
  assert.ok(n1.id && n2.id && n1.id !== n2.id);
  const notes = getCachedLoveNotes();
  assert.equal(notes.some((n) => n.author === 'anuj' && n.body === 'Proud of you today'), true);
  assert.equal(notes.some((n) => n.author === 'anvesha' && n.body === 'Missing you too'), true);
});

test('chat retention days, reactions, and clearWhisperChat sync cleanly', async () => {
  installMockBrowserStorage();
  const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const tenDaysAgo = Date.now() - 10 * 24 * 60 * 60 * 1000;

  await updateChatRetentionDays(7, 'anvesha');
  await saveSecretWhisper('anuj', 'Keeping week history', [
    { id: 'w-10d', from: 'anuj', text: 'Too old', at: tenDaysAgo },
    { id: 'w-3d', from: 'anvesha', text: 'Within 7 days', at: threeDaysAgo }
  ]);
  const stored7 = JSON.parse(globalThis.localStorage.getItem('anvesha_couple_state_v1'));
  assert.equal(stored7.chatRetention.days, 7);
  assert.equal(stored7.whisperHistory.some((w) => w.id === 'w-3d'), true);
  assert.equal(stored7.whisperHistory.some((w) => w.id === 'w-10d'), false);

  await updateChatRetentionDays(0, 'anuj');
  const foreverMsg = await saveSecretWhisper('anuj', 'Saved forever', [
    { id: 'w-forever', from: 'anvesha', text: 'Always keep', at: tenDaysAgo }
  ]);
  const storedForever = JSON.parse(globalThis.localStorage.getItem('anvesha_couple_state_v1'));
  assert.equal(storedForever.whisperHistory.some((w) => w.id === 'w-forever'), true);

  await saveWhisperReaction(foreverMsg.id, '❤️', 'anvesha');
  const reacted = JSON.parse(globalThis.localStorage.getItem('anvesha_couple_state_v1'));
  assert.equal(reacted.whisperReactions[foreverMsg.id].anvesha, '❤️');

  await clearWhisperChat('anuj');
  const clearedMerged = mergeWhisperHistory(
    { whisperHistory: [foreverMsg] },
    JSON.parse(globalThis.localStorage.getItem('anvesha_couple_state_v1'))
  );
  assert.equal(clearedMerged.length, 0);
});

test('device-aware AI Hinglish/English flirt notification adapts to battery, silent mode & syncs lastAiPush', async () => {
  installMockBrowserStorage();
  assert.equal(
    pickDeviceTriggerContext({ partnerDevice: { batteryPct: 14, charging: false } }).reason,
    'low_battery'
  );
  assert.equal(
    pickDeviceTriggerContext({ partnerDevice: { batteryPct: 80, ringerMode: 'silent' } }).reason,
    'silent_or_dnd'
  );

  const generated = await generateAiCringeFlirtNotification({
    senderRole: 'anuj',
    senderName: 'Anuj',
    partnerName: 'Anvesha',
    partnerDevice: { batteryPct: 14, charging: false, platform: 'Android' },
    period: 'night'
  });
  assert.ok(generated.title && generated.body);
  assert.equal(generated.triggerReason, 'low_battery');

  const pushed = await sendAiFlirtNotification({
    from: 'anuj',
    fromName: 'Anuj',
    title: generated.title,
    body: generated.body,
    triggerReason: generated.triggerReason
  });
  const merged = mergeCoupleState({}, { lastAiPush: pushed });
  assert.equal(merged.lastAiPush.body, generated.body);
  assert.equal(merged.lastAiPush.from, 'anuj');
});

test('calendarIntegration formats Google Calendar & ICS yearly reminders cleanly', () => {
  const next = getNextOccurrenceDate(11, 18, Date.UTC(2026, 11, 3)); // Dec 3 2026 -> next Nov 18 is 2027
  assert.equal(next.year, 2027);
  assert.equal(next.yyyymmdd, '20271118');
  assert.equal(next.nextDayYyyymmdd, '20271119');

  const occ = { id: 'occ-1', title: 'Anniversary', month: 11, day: 18, emoji: '💝' };
  const gcalUrl = buildGoogleCalendarUrl(occ);
  assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(gcalUrl.includes('RRULE%3AFREQ%3DYEARLY'));
  assert.ok(gcalUrl.includes('Anniversary'));

  const ics = buildIcsContent(occ);
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('RRULE:FREQ=YEARLY'));
  assert.ok(ics.includes('BEGIN:VALARM'));
});

test('Study tab helpers compute stats, parse YouTube audio URLs, sync progress & generate offline quiz', async () => {
  installMockBrowserStorage();
  assert.equal(parseYoutubeVideoId('https://www.youtube.com/watch?v=jfKfPfyJRdk'), 'jfKfPfyJRdk');
  assert.equal(parseYoutubeVideoId('https://youtu.be/4xDzrJKXOOY'), '4xDzrJKXOOY');
  assert.equal(parseYoutubeVideoId('https://www.youtube.com/shorts/lTRiuFIWV54'), 'lTRiuFIWV54');
  assert.equal(parseYoutubeVideoId('invalid-link'), null);

  const todayKey = getIstDateKey();
  const yesterdayKey = getIstDateKey(Date.now() - 86_400_000);
  const stats = computeStudyStats(
    {
      tasks: [
        { id: 't1', title: 'Revise graphs', subject: 'DSA', done: true },
        { id: 't2', title: 'Mock test', subject: 'System Design', done: false }
      ],
      learningLogs: [
        { id: 'l1', subject: 'DSA', minutes: 45, note: 'Trees', dateKey: todayKey },
        { id: 'l2', subject: 'System Design', minutes: 30, note: 'Caching', dateKey: yesterdayKey }
      ],
      quizResults: [{ id: 'q1', topic: 'DSA', score: 4, total: 5, dateKey: todayKey }]
    },
    todayKey
  );
  assert.equal(stats.todayMinutes, 45);
  assert.equal(stats.totalMinutes, 75);
  assert.equal(stats.streakDays, 2);
  assert.equal(stats.completedTasks, 1);
  assert.equal(stats.totalTasks, 2);
  assert.equal(stats.avgQuizPct, 80);

  await savePartnerStudyProgress('anuj', {
    todayMinutes: 45,
    totalMinutes: 75,
    streakDays: 2,
    completedTasks: 1,
    totalTasks: 2,
    avgQuizPct: 80,
    activeSubject: 'DSA',
    studyingNow: true
  });
  const merged = mergeCoupleState({}, { studyProgress: { anuj: { todayMinutes: 45, studyingNow: true } } });
  assert.equal(merged.studyProgress.anuj.todayMinutes, 45);
  assert.equal(merged.studyProgress.anuj.studyingNow, true);

  const quiz = await generateStudyQuickQuiz({ subject: 'DSA', topic: 'Trees', difficulty: 'hard', count: 5 });
  assert.equal(quiz.subject, 'DSA');
  assert.equal(quiz.difficulty, 'hard');
  assert.ok(Array.isArray(quiz.questions) && quiz.questions.length >= 3);
  for (const q of quiz.questions) {
    assert.ok(q.question && Array.isArray(q.options) && q.options.length >= 2);
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }

  // Personalized subjects for both partners + LeetCode-style green streak heatmap
  assert.deepEqual(sanitizeSubjectList([' Physics ', 'physics', 'Chemistry', '']), ['Physics', 'Chemistry']);
  const savedPartnerSubjects = await savePartnerStudySubjects('anvesha', ['Anatomy', 'Physiology']);
  assert.deepEqual(savedPartnerSubjects, ['Anatomy', 'Physiology']);
  assert.equal(stats.bestStreakDays, 2);
  assert.equal(stats.activeDays, 2);
  assert.equal(stats.dailyActivity[todayKey].minutes, 45);
  assert.equal(stats.dailyActivity[todayKey].quizzes, 1);

  const heatmap = buildStudyHeatmapWeeks(stats.dailyActivity, 16);
  assert.equal(heatmap.weeks.length, 16);
  assert.equal(heatmap.weeks[0].length, 7);
  assert.ok(heatmap.activeDays >= 2);
  assert.ok(heatmap.totalMinutesInWindow >= 75);

  // Background-aware recommendations (B.Tech vs Commerce) & Partner shared test + scoreboard
  assert.equal(getBackgroundMeta('anuj').label, 'B.Tech');
  assert.equal(getBackgroundMeta('anvesha').label, 'Commerce');
  const anveshaRecs = getRecommendedQuizzesForPerson('anvesha', ['Corporate Law']);
  assert.equal(anveshaRecs[0].subject, 'Corporate Law');
  assert.ok(anveshaRecs.some((r) => r.subject === 'Accountancy'));

  const challenge = await createStudyChallenge({
    from: 'anuj',
    fromName: 'Anuj',
    to: 'anvesha',
    subject: 'Accountancy',
    title: 'Balance Sheet Sprint',
    difficulty: 'medium',
    questions: [
      {
        question: 'Which asset is a current asset?',
        options: ['Goodwill', 'Cash & Bank', 'Machinery', 'Patents'],
        correctIndex: 1
      }
    ]
  });
  assert.ok(challenge && challenge.subject === 'Accountancy');
  const attempt = await submitStudyChallengeResult(challenge.id, 'anvesha', { score: 1, total: 1, pct: 100, dateKey: todayKey });
  assert.equal(attempt.pct, 100);

  // User-isolated starter subjects & once-per-version walkthrough tracking
  const anujDefaults = loadStudyData('anuj');
  const anveshaDefaults = loadStudyData('anvesha');
  assert.ok(anujDefaults.subjects.includes('DSA'));
  assert.ok(!anujDefaults.subjects.includes('Accountancy'));
  assert.ok(anveshaDefaults.subjects.includes('Accountancy'));
  assert.ok(!anveshaDefaults.subjects.includes('DSA'));

  assert.equal(hasSeenStudyFeatureTour('anuj'), false);
  markStudyFeatureTourSeen('anuj');
  assert.equal(hasSeenStudyFeatureTour('anuj'), true);
  assert.equal(hasSeenStudyFeatureTour('anvesha'), false);
});

test('saveSecretWhisper resets reply fields to null when sending subsequent non-reply messages', async () => {
  installMockBrowserStorage();
  const first = await saveSecretWhisper('anuj', 'Study 🤭', [], { id: 'w-orig' });
  const reply = await saveSecretWhisper('anvesha', 'Okay!', [], {
    id: 'w-rep',
    replyToMessageId: first.id,
    replyPreview: 'Anuj: Study 🤭'
  });
  assert.equal(reply.replyToMessageId, 'w-orig');
  assert.equal(reply.replyPreview, 'Anuj: Study 🤭');

  const nextPlain = await saveSecretWhisper('anuj', 'Miss you', [], { id: 'w-plain' });
  assert.equal(nextPlain.replyToMessageId, null);
  assert.equal(nextPlain.replyPreview, null);
});

test('notification routing keeps exact destinations and safely handles old reminders', () => {
  assert.deepEqual(normalizeNotificationTarget({
    target: 'checkin', slot: 'evening', dateKey: '2024-02-29', body: 'Private message'
  }), { target: 'checkin', slot: 'evening', dateKey: '2024-02-29' });
  assert.deepEqual(normalizeNotificationTarget({
    target: 'chat', itemId: 'message-a_b:123', from: 'Anuj'
  }), { target: 'chat', itemId: 'message-a_b:123' });
  assert.deepEqual(normalizeNotificationTarget({
    target: 'checkin', slot: 'noon', dateKey: '2025-02-29', itemId: '"><img>'
  }), { target: 'checkin' });
  assert.equal(normalizeNotificationTarget({ target: 'constructor' }), null);
  assert.equal(normalizeNotificationTarget({ target: ['chat'] }), null);
  assert.deepEqual(targetForLocalNotification({ id: 1003 }), { target: 'checkin', slot: 'morning' });
  assert.deepEqual(targetForLocalNotification({ id: 1004 }), { target: 'checkin', slot: 'evening' });
  assert.deepEqual(targetForLocalNotification({ id: 5102 }), { target: 'study-reminder' });
  assert.deepEqual(targetForLocalNotification({
    id: 1003, extra: { target: 'chat', itemId: 'msg-123' }
  }), { target: 'chat', itemId: 'msg-123' });
  assert.deepEqual(targetForLocalNotification({
    title: 'Partner sent a photo 📸', body: 'Evening photo'
  }), { target: 'checkin', slot: 'evening' });
  assert.deepEqual(targetForTyping('note'), { target: 'letters' });
  assert.deepEqual(targetForTyping('alarm'), { target: 'signal' });
  assert.deepEqual(targetForPhotoActivity({
    id: 'photo-2', label: 'Added a new photo',
    destination: { target: 'album', activityId: 'photo-2', itemId: 'memory-123' }
  }), { target: 'album', itemId: 'memory-123' });
  assert.deepEqual(targetForPhotoActivity({
    id: 'photo-3', label: 'Morning photo 📸',
    destination: { target: 'album', activityId: 'photo-2', itemId: 'memory-123' }
  }), { target: 'checkin', slot: 'morning' });
});

test('service worker focuses an open app, cold-launches with a destination, and can load the cached shell', async () => {
  const worker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  const origin = 'https://agnnu.example';
  const scope = origin + '/';
  const handlers = new Map();
  const target = { target: 'chat', itemId: 'whisper-123' };
  const shell = { title: 'Cached shell' };
  let focused = 0;
  let closed = 0;
  let opened;
  let clients = [{
    url: scope,
    focus: async () => { focused++; },
    postMessage: (message, [port]) => {
      assert.equal(message.type, 'agnnu:notification-action');
      assert.equal(message.target.itemId, target.itemId);
      port.postMessage(true);
      port.close();
    }
  }];
  runInNewContext(worker, {
    self: {
      registration: { scope },
      location: { origin },
      addEventListener: (event, fn) => handlers.set(event, fn),
      clients: {
        matchAll: async () => clients,
        openWindow: async (url) => { opened = url; }
      }
    },
    URL, MessageChannel, setTimeout, clearTimeout,
    fetch: async () => { throw new Error('offline'); },
    caches: { match: async (request) => request === '/' ? shell : undefined }
  });
  const tap = () => new Promise((resolve) => handlers.get('notificationclick')({
    notification: { data: target, close: () => { closed++; } },
    waitUntil: resolve
  }));
  await tap();
  assert.equal(focused, 1);
  assert.equal(opened, undefined);
  clients = [{ url: 'https://example.com/' }];
  await tap();
  assert.equal(closed, 2);
  assert.deepEqual(JSON.parse(new URL(opened).searchParams.get('agnnuNotice')), target);
  const response = await new Promise((resolve) => handlers.get('fetch')({
    request: { method: 'GET', mode: 'navigate', url: opened },
    respondWith: resolve
  }));
  assert.equal(response, shell);
});

test('daily photos display once per person across both legacy slots', () => {
  const early = { imageUrl: 'early', at: 5 };
  const late = { imageUrl: 'late', at: 9 };
  const row = { morning: { anuj: early, anvesha: late }, evening: { anuj: late } };
  assert.deepEqual(getDailyPhoto(row, 'anuj'), { entry: late, slot: 'evening' });
  assert.deepEqual(getDailyPhoto(row, 'anvesha'), { entry: late, slot: 'morning' });
  assert.equal(getDailyPhoto({}, 'anvesha'), null);
});

test('weather maps forecast codes to the matching care tip and rejects invalid readings', () => {
  const weather = (weather_code, is_day = 1) => describeDailyWeather({ weather_code, is_day, temperature_2m: 21.4 });
  assert.equal(weather(45).theme, 'fog');
  assert.match(weather(80).tip, /umbrella/);
  assert.equal(weather(95).theme, 'storm');
  assert.equal(weather(0, 0).daylight, false);
  assert.equal(weather(0).temperature, 21);
  assert.equal(weather(999), null);
  assert.equal(describeDailyWeather({ weather_code: 0 }), null);
});

test('Android resolves hosted cloud APIs without optional build-time endpoint variables', () => {
  const native = { Capacitor: { isNativePlatform: () => true }, location: { protocol: 'https:' } };
  for (const path of ['/api/pair', '/api/media/sign', '/api/media/destroy', '/api/groq']) {
    assert.equal(resolveAppApiUrl('', path, native), `https://agunnu.vercel.app${path}`);
  }
  assert.equal(resolveAppApiUrl('', '/api/pair', { location: { protocol: 'https:' } }), '/api/pair');
  assert.equal(resolveAppApiUrl('https://example.com/custom', '/api/pair', native), 'https://example.com/custom');
});

test('profile invites use the public Agnnu URL and encode the username', () => {
  assert.equal(buildProfileInviteUrl('anvesha_18nov'), 'https://agunnu.vercel.app/?u=anvesha_18nov');
  const encoded = new URL(buildProfileInviteUrl('name&role=other'));
  assert.deepEqual([...encoded.searchParams], [['u', 'name&role=other']]);
});

test('saved forecast advances offline at the hour, changes night scene and expires', async () => {
  const { selectSkyForecast, HOUR } = await import('../src/services/skyForecast.js');
  const start = Date.UTC(2026, 11, 5, 12);
  const hours = { time: [0, 1, 2].map(i => (start + i * HOUR) / 1000),
    temperature_2m: [23, 20, 18], weather_code: [0, 63, 45], is_day: [1, 0, 0] };
  const saved = JSON.parse(JSON.stringify({ data: { hourly: hours } }));
  assert.equal(selectSkyForecast(saved, start - 1), null);
  assert.equal(selectSkyForecast(saved, start + HOUR - 1).theme, 'clear');
  const next = selectSkyForecast(saved, start + HOUR);
  assert.equal(next.theme, 'rain');
  assert.equal(next.daylight, false);
  assert.equal(next.upcoming[0].theme, 'fog');
  assert.equal(selectSkyForecast(saved, start + 3 * HOUR), null);
  assert.equal(selectSkyForecast({}, start), null);
});

test('Daily recovers only tagged Album uploads, preserves original check-ins and separates IST dates and partners', async () => {
  const { includeAlbumDailyPhotos, getDailyPhoto } = await import('../src/utils/dailyPhoto.js');
  const at = Date.parse('2026-12-04T18:31:00Z');
  const album = { id: 'daily-' + at + '-abc', uploadedBy: 'anvesha', createdAt: at, src: 'https://example.test/photo.jpg' };
  const existing = { dateKey: '2026-12-05', evening: { anuj: { imageUrl: '/mine.jpg', note: 'original note' } } };
  const rows = includeAlbumDailyPhotos([existing], [album,
    { ...album, id: 'ordinary', uploadedBy: 'anuj', dailyDateKey: '2026-12-02' },
    { ...album, id: 'daily-' + at + '-other', uploadedBy: 'anuj' },
    { ...album, dailyDateKey: '2026-12-04', dailySlot: 'evening' }
  ]);
  assert.deepEqual(rows.map(r => r.dateKey), ['2026-12-05', '2026-12-04']);
  assert.equal(getDailyPhoto(rows[0], 'anuj').entry.note, 'original note');
  assert.equal(getDailyPhoto(rows[0], 'anvesha').entry.imageUrl, album.src);
  assert.equal(getDailyPhoto(rows[1], 'anvesha').slot, 'evening');
  assert.equal(existing.morning, undefined);
});
