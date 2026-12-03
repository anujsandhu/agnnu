import { getIstDateKey } from './istTime.js';

const STUDY_STORAGE_PREFIX = 'agnnu_study_data_v1_';
const STUDY_TIMER_KEY = 'agnnu_study_timer_v1';
export const STUDY_TOUR_VERSION = '2.6.3';
const STUDY_TOUR_KEY_PREFIX = 'agnnu_study_tour_seen_v1_';
const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const DEFAULT_STUDY_TRACKS = [
  { id: 'trk-lofi', title: 'Lofi Chill Beats · Focus', artist: 'Study Radio', videoId: 'jfKfPfyJRdk' },
  { id: 'trk-synth', title: 'Warm Ambient Study Space', artist: 'Deep Work', videoId: '4xDzrJKXOOY' },
  { id: 'trk-piano', title: 'Soft Rain & Piano', artist: 'Calm Notes', videoId: 'lTRiuFIWV54' },
  { id: 'trk-night', title: 'Late Night Coding & Reading', artist: 'Midnight Mix', videoId: 'n61ULEU7CO0' }
];

export const BTECH_SUBJECTS = [
  'DSA',
  'Operating Systems',
  'DBMS',
  'Computer Networks',
  'System Design',
  'JavaScript / React',
  'Python & AI',
  'COA',
  'Software Engineering',
  'Engineering Math'
];

export const COMMERCE_SUBJECTS = [
  'Accountancy',
  'Business Studies',
  'Economics',
  'Financial Management',
  'Taxation & GST',
  'Corporate Law',
  'Cost Accounting',
  'Auditing',
  'Marketing',
  'Business Math'
];

export const STUDY_SUBJECTS = [
  ...BTECH_SUBJECTS,
  ...COMMERCE_SUBJECTS,
  'English',
  'General'
];

export function getDefaultBackgroundKey(role = 'anuj') {
  return role === 'anvesha' ? 'commerce' : 'btech';
}

export function getBackgroundMeta(role = 'anuj', overrideBg = '') {
  const key = overrideBg === 'commerce' || overrideBg === 'btech'
    ? overrideBg
    : getDefaultBackgroundKey(role);
  if (key === 'commerce') {
    return {
      key: 'commerce',
      label: 'Commerce',
      suggestions: COMMERCE_SUBJECTS,
      recommendations: [
        { subject: 'Accountancy', topic: 'Balance Sheet & Ratio Analysis', difficulty: 'medium', tag: 'Core Commerce' },
        { subject: 'Economics', topic: 'Demand Elasticity & National Income', difficulty: 'easy', tag: 'Quick Revision' },
        { subject: 'Taxation & GST', topic: 'Input Tax Credit & Deductions', difficulty: 'hard', tag: 'Exam Prep' },
        { subject: 'Business Studies', topic: 'Financial Markets & SEBI', difficulty: 'medium', tag: 'Concept Check' },
        { subject: 'Financial Management', topic: 'Capital Budgeting & NPV', difficulty: 'hard', tag: 'Numerical' }
      ]
    };
  }
  return {
    key: 'btech',
    label: 'B.Tech',
    suggestions: BTECH_SUBJECTS,
    recommendations: [
      { subject: 'DSA', topic: 'Trees, Graphs & Binary Search', difficulty: 'medium', tag: 'Interview Prep' },
      { subject: 'Operating Systems', topic: 'Deadlocks, Paging & Scheduling', difficulty: 'medium', tag: 'Core CS' },
      { subject: 'DBMS', topic: 'Normalization & SQL Joins', difficulty: 'easy', tag: 'Quick Revision' },
      { subject: 'System Design', topic: 'Caching, Sharding & Load Balancing', difficulty: 'hard', tag: 'Architecture' },
      { subject: 'Computer Networks', topic: 'TCP Congestion & HTTP/TLS', difficulty: 'medium', tag: 'Core CS' }
    ]
  };
}

/**
 * Merges static background-aware recommendations (B.Tech for Anuj, Commerce for Anvesha)
 * with tailored topic suggestions for any custom subjects the user added.
 */
export function getRecommendedQuizzesForPerson(role = 'anuj', subjects = [], overrideBg = '') {
  const meta = getBackgroundMeta(role, overrideBg);
  const custom = sanitizeSubjectList(subjects);
  const out = [];
  const seenSubjects = new Set();

  // First prioritize custom subjects already in the user's syllabus
  for (const subj of custom) {
    const existingRec = meta.recommendations.find((r) => r.subject.toLowerCase() === subj.toLowerCase());
    if (existingRec) {
      out.push(existingRec);
    } else {
      out.push({
        subject: subj,
        topic: `Key Concepts in ${subj}`,
        difficulty: 'medium',
        tag: `${meta.label} · Your Subject`
      });
    }
    seenSubjects.add(subj.toLowerCase());
  }

  // Fill with background-matched recommendations not yet listed
  for (const rec of meta.recommendations) {
    if (!seenSubjects.has(rec.subject.toLowerCase())) {
      out.push(rec);
      seenSubjects.add(rec.subject.toLowerCase());
    }
  }

  return out.slice(0, 6);
}

export function sanitizeSubjectList(list = []) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 36);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

export function createDefaultStudyData(me = 'anuj') {
  const starterSubjects = me === 'anvesha'
    ? ['Accountancy', 'Business Studies', 'Economics']
    : ['DSA', 'DBMS', 'Operating Systems'];
  return {
    subjects: starterSubjects,
    tasks: [],
    reminders: [],
    learningLogs: [],
    quizResults: [],
    tracks: DEFAULT_STUDY_TRACKS.slice()
  };
}

export function loadStudyData(me = 'anuj') {
  const role = me === 'anvesha' ? 'anvesha' : 'anuj';
  const key = `${STUDY_STORAGE_PREFIX}${role}`;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    if (!parsed || typeof parsed !== 'object') return createDefaultStudyData(role);
    const sanitizedSubjs = sanitizeSubjectList(parsed.subjects);
    return {
      subjects: Array.isArray(parsed.subjects)
        ? sanitizedSubjs
        : createDefaultStudyData(role).subjects,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      learningLogs: Array.isArray(parsed.learningLogs) ? parsed.learningLogs : [],
      quizResults: Array.isArray(parsed.quizResults) ? parsed.quizResults : [],
      tracks: Array.isArray(parsed.tracks) && parsed.tracks.length > 0
        ? parsed.tracks
        : DEFAULT_STUDY_TRACKS.slice()
    };
  } catch {
    return createDefaultStudyData(role);
  }
}

export function hasSeenStudyFeatureTour(me = 'anuj', version = STUDY_TOUR_VERSION) {
  const role = me === 'anvesha' ? 'anvesha' : 'anuj';
  try {
    return localStorage.getItem(`${STUDY_TOUR_KEY_PREFIX}${role}`) === String(version);
  } catch {
    return false;
  }
}

export function markStudyFeatureTourSeen(me = 'anuj', version = STUDY_TOUR_VERSION) {
  const role = me === 'anvesha' ? 'anvesha' : 'anuj';
  try {
    localStorage.setItem(`${STUDY_TOUR_KEY_PREFIX}${role}`, String(version));
  } catch {
    // Ignore storage quota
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

export function computeStudyStats(data, todayKey = getIstDateKey(), nowMs = Date.now()) {
  const logs = Array.isArray(data?.learningLogs) ? data.learningLogs : [];
  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const quizzes = Array.isArray(data?.quizResults) ? data.quizResults : [];

  let todayMinutes = 0;
  let totalMinutes = 0;
  const activeDayKeys = new Set();
  const bySubject = {};
  const dailyActivity = {};

  const ensureDay = (dKey) => {
    if (!dailyActivity[dKey]) {
      dailyActivity[dKey] = { minutes: 0, sessions: 0, quizzes: 0, tasks: 0 };
    }
    return dailyActivity[dKey];
  };

  for (const entry of logs) {
    const mins = Math.max(0, Number(entry?.minutes) || 0);
    totalMinutes += mins;
    const dKey = entry?.dateKey || (entry?.at ? getIstDateKey(entry.at) : '');
    if (dKey) {
      activeDayKeys.add(dKey);
      const dayRec = ensureDay(dKey);
      dayRec.minutes += mins;
      if (entry?.kind === 'task') dayRec.tasks += 1;
      else if (entry?.kind !== 'quiz') dayRec.sessions += 1;
    }
    if (dKey === todayKey) todayMinutes += mins;
    const subj = entry?.subject || 'General';
    bySubject[subj] = (bySubject[subj] || 0) + mins;
  }

  for (const q of quizzes) {
    const dKey = q?.dateKey || (q?.at ? getIstDateKey(q.at) : '');
    if (dKey) {
      activeDayKeys.add(dKey);
      ensureDay(dKey).quizzes += 1;
    }
  }

  // Consecutive IST study streak ending today (or yesterday if today hasn't started yet)
  let streakDays = 0;
  const startOffset = activeDayKeys.has(todayKey) ? 0 : 1;
  for (let i = startOffset; i < 365; i++) {
    const checkKey = getIstDateKey(nowMs - i * 86_400_000);
    if (activeDayKeys.has(checkKey)) streakDays += 1;
    else break;
  }

  // Longest historical consecutive IST study streak
  let bestStreakDays = streakDays;
  if (activeDayKeys.size > 0) {
    const sortedMs = [...activeDayKeys]
      .map((k) => Date.parse(`${k}T00:00:00Z`))
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b);
    let run = 0;
    let prev = null;
    for (const ms of sortedMs) {
      if (prev !== null && Math.round((ms - prev) / 86_400_000) === 1) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > bestStreakDays) bestStreakDays = run;
      prev = ms;
    }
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
    bestStreakDays,
    activeDays: activeDayKeys.size,
    completedTasks,
    totalTasks: tasks.length,
    quizzesTaken: quizzes.length,
    avgQuizPct,
    bySubject,
    dailyActivity
  };
}

export function getHeatmapIntensityLevel(dayRecord) {
  if (!dayRecord) return 0;
  const mins = Math.max(0, Number(dayRecord.minutes) || 0);
  const quizzes = Math.max(0, Number(dayRecord.quizzes) || 0);
  const tasks = Math.max(0, Number(dayRecord.tasks) || 0);
  const effectiveScore = mins + quizzes * 8 + tasks * 5;
  if (effectiveScore <= 0) return 0;
  if (effectiveScore < 20) return 1;
  if (effectiveScore < 45) return 2;
  if (effectiveScore < 90) return 3;
  return 4;
}

export function mergeDailyActivityMaps(mapA = {}, mapB = {}) {
  const out = {};
  for (const src of [mapA, mapB]) {
    if (!src || typeof src !== 'object') continue;
    for (const [key, val] of Object.entries(src)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val) continue;
      if (!out[key]) out[key] = { minutes: 0, sessions: 0, quizzes: 0, tasks: 0 };
      out[key].minutes += Math.max(0, Number(val.minutes) || 0);
      out[key].sessions += Math.max(0, Number(val.sessions) || 0);
      out[key].quizzes += Math.max(0, Number(val.quizzes) || 0);
      out[key].tasks += Math.max(0, Number(val.tasks) || 0);
    }
  }
  return out;
}

/**
 * Builds a LeetCode / GitHub-style Sunday-through-Saturday heatmap matrix for the last `weeksCount` weeks in IST.
 */
export function buildStudyHeatmapWeeks(dailyActivity = {}, weeksCount = 16, nowMs = Date.now()) {
  const count = Math.max(8, Math.min(26, Number(weeksCount) || 16));
  const todayKey = getIstDateKey(nowMs);
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const todayUtcMidnight = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
  const todayWeekday = new Date(todayUtcMidnight).getUTCDay(); // 0=Sun..6=Sat
  const endOfThisWeekMs = todayUtcMidnight + (6 - todayWeekday) * 86_400_000;
  const startGridMs = endOfThisWeekMs - (count * 7 - 1) * 86_400_000;

  const weeks = [];
  const monthLabels = [];
  let prevMonth = -1;
  let activeDays = 0;
  let totalMinutesInWindow = 0;

  for (let w = 0; w < count; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const cellMs = startGridMs + (w * 7 + d) * 86_400_000;
      const dt = new Date(cellMs);
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth();
      const dayNum = dt.getUTCDate();
      const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const isFuture = cellMs > todayUtcMidnight;
      const rec = !isFuture ? (dailyActivity?.[dateKey] || null) : null;
      const minutes = Math.max(0, Number(rec?.minutes) || 0);
      const quizzes = Math.max(0, Number(rec?.quizzes) || 0);
      const tasks = Math.max(0, Number(rec?.tasks) || 0);
      const level = isFuture ? -1 : getHeatmapIntensityLevel(rec);

      if (!isFuture && level > 0) activeDays += 1;
      totalMinutesInWindow += minutes;

      if (d === 0 && m !== prevMonth && !isFuture) {
        monthLabels.push({ weekIndex: w, label: MONTH_SHORT[m] });
        prevMonth = m;
      }

      col.push({
        dateKey,
        weekday: d,
        label: `${MONTH_SHORT[m]} ${dayNum}`,
        minutes,
        quizzes,
        tasks,
        level,
        isToday: dateKey === todayKey,
        isFuture
      });
    }
    weeks.push(col);
  }

  return {
    weeks,
    monthLabels,
    activeDays,
    totalMinutesInWindow
  };
}
