import { getIstDateKey } from './istTime.js';

const STUDY_STORAGE_PREFIX = 'agnnu_study_data_v1_';
const STUDY_TIMER_KEY = 'agnnu_study_timer_v1';

export const DEFAULT_STUDY_TRACKS = [
  { id: 'trk-lofi', title: 'Lofi Chill Beats · Focus', artist: 'Study Radio', videoId: 'jfKfPfyJRdk' },
  { id: 'trk-synth', title: 'Warm Ambient Study Space', artist: 'Deep Work', videoId: '4xDzrJKXOOY' },
  { id: 'trk-piano', title: 'Soft Rain & Piano', artist: 'Calm Notes', videoId: 'lTRiuFIWV54' },
  { id: 'trk-night', title: 'Late Night Coding & Reading', artist: 'Midnight Mix', videoId: 'n61ULEU7CO0' }
];

export const STUDY_SUBJECTS = [
  'DSA',
  'JavaScript',
  'System Design',
  'OS & DBMS',
  'English',
  'Math',
  'Notes',
  'General'
];

export function createDefaultStudyData() {
  return {
    tasks: [],
    reminders: [],
    learningLogs: [],
    quizResults: [],
    tracks: DEFAULT_STUDY_TRACKS.slice()
  };
}

export function loadStudyData(me = 'anuj') {
  const key = `${STUDY_STORAGE_PREFIX}${me === 'anvesha' ? 'anvesha' : 'anuj'}`;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    if (!parsed || typeof parsed !== 'object') return createDefaultStudyData();
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      learningLogs: Array.isArray(parsed.learningLogs) ? parsed.learningLogs : [],
      quizResults: Array.isArray(parsed.quizResults) ? parsed.quizResults : [],
      tracks: Array.isArray(parsed.tracks) && parsed.tracks.length > 0
        ? parsed.tracks
        : DEFAULT_STUDY_TRACKS.slice()
    };
  } catch {
    return createDefaultStudyData();
  }
}

export function saveStudyData(me = 'anuj', data) {
  const key = `${STUDY_STORAGE_PREFIX}${me === 'anvesha' ? 'anvesha' : 'anuj'}`;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveStudyTimer() {
  try {
    return JSON.parse(localStorage.getItem(STUDY_TIMER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveActiveStudyTimer(timerState) {
  try {
    if (!timerState) localStorage.removeItem(STUDY_TIMER_KEY);
    else localStorage.setItem(STUDY_TIMER_KEY, JSON.stringify(timerState));
  } catch {
    // Ignore
  }
}

export function computeStudyStats(data, todayKey = getIstDateKey()) {
  const logs = Array.isArray(data?.learningLogs) ? data.learningLogs : [];
  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const quizzes = Array.isArray(data?.quizResults) ? data.quizResults : [];

  let todayMinutes = 0;
  let totalMinutes = 0;
  const activeDayKeys = new Set();
  const bySubject = {};

  for (const entry of logs) {
    const mins = Math.max(0, Number(entry?.minutes) || 0);
    totalMinutes += mins;
    const dKey = entry?.dateKey || (entry?.at ? getIstDateKey(entry.at) : '');
    if (dKey) activeDayKeys.add(dKey);
    if (dKey === todayKey) todayMinutes += mins;
    const subj = entry?.subject || 'General';
    bySubject[subj] = (bySubject[subj] || 0) + mins;
  }

  for (const q of quizzes) {
    const dKey = q?.dateKey || (q?.at ? getIstDateKey(q.at) : '');
    if (dKey) activeDayKeys.add(dKey);
  }

  // Consecutive IST study streak ending today (or yesterday if today hasn't started yet)
  let streakDays = 0;
  const now = Date.now();
  const startOffset = activeDayKeys.has(todayKey) ? 0 : 1;
  for (let i = startOffset; i < 90; i++) {
    const checkKey = getIstDateKey(now - i * 86_400_000);
    if (activeDayKeys.has(checkKey)) streakDays += 1;
    else break;
  }

  const completedTasks = tasks.filter((t) => Boolean(t.done)).length;
  const avgQuizPct = quizzes.length > 0
    ? Math.round(
        quizzes.reduce((sum, q) => sum + ((q.score || 0) / Math.max(1, q.total || 5)) * 100, 0) / quizzes.length
      )
    : 0;

  return {
    todayMinutes,
    totalMinutes,
    streakDays,
    completedTasks,
    totalTasks: tasks.length,
    quizzesTaken: quizzes.length,
    avgQuizPct,
    bySubject
  };
}
