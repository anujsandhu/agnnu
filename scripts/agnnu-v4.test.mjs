import test from 'node:test';
import assert from 'node:assert/strict';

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
  getCachedLoveNotes,
  mergeCoupleState,
  mergeWhisperHistory,
  saveSecretWhisper,
  saveWhisperReaction,
  sendAiFlirtNotification,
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
