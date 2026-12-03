import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowClockwise,
  Check,
  CheckCircle,
  Clock,
  Fire,
  Pause,
  Play,
  Plus,
  Sparkle,
  Trash,
  X
} from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import {
  StudyBell3D,
  StudyBook3D,
  StudyCap3D,
  StudyChecklist3D,
  StudyFlame3D,
  StudyQuizBrain3D,
  StudyTimer3D
} from './Icons3D.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import { InAppDatePicker } from './ui/InAppDatePicker.jsx';
import { InAppSelect } from './ui/InAppSelect.jsx';
import PartnerQuizHub from './PartnerQuizHub.jsx';
import StudyHeatmap from './StudyHeatmap.jsx';
import StudyMusicPlayer from './StudyMusicPlayer.jsx';
import { m3CardProps, M3_TOAST_MOTION } from '../utils/androidMotion.js';
import { launchConfetti } from '../utils/confetti.js';
import { getIstDateKey } from '../utils/istTime.js';
import { scheduleStudyReminders, showInstantNotification } from '../utils/notifications.js';
import { generateStudyQuickQuiz } from '../services/groq.js';
import {
  savePartnerStudyProgress,
  savePartnerStudySubjects,
  sendCouplePing
} from '../services/firestore.js';
import {
  computeStudyStats,
  getBackgroundMeta,
  getRecommendedQuizzesForPerson,
  loadActiveStudyTimer,
  loadStudyData,
  sanitizeSubjectList,
  saveActiveStudyTimer,
  saveStudyData
} from '../utils/studyStorage.js';

const PRESET_DURATIONS = [
  { id: '15', mins: 15, label: '15m Sprint' },
  { id: '25', mins: 25, label: '25m Pomodoro' },
  { id: '50', mins: 50, label: '50m Deep' },
  { id: '0', mins: 0, label: 'Stopwatch' }
];

const CUSTOM_MINUTE_OPTIONS = [
  { id: '10', label: '10 mins' },
  { id: '15', label: '15 mins' },
  { id: '20', label: '20 mins' },
  { id: '25', label: '25 mins' },
  { id: '30', label: '30 mins' },
  { id: '45', label: '45 mins' },
  { id: '60', label: '60 mins' },
  { id: '90', label: '90 mins' },
  { id: '120', label: '120 mins' }
];

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  id: String(h),
  label: `${String(h).padStart(2, '0')}:00`
}));

const MIN_OPTIONS = [0, 15, 30, 45].map((m) => ({
  id: String(m),
  label: `:${String(m).padStart(2, '0')}`
}));

function formatTimerClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function StudyTabView({
  me,
  coupleState,
  onOpenSettings,
  isOnline = true,
  haptic
}) {
  const [studyData, setStudyData] = useState(() => loadStudyData(me));
  const [sectionFilter, setSectionFilter] = useState('all'); // 'all' | 'timer' | 'tasks' | 'quiz' | 'track'
  const [toast, setToast] = useState('');

  // Focus Study Timer State (persisted so tab switching never resets!)
  const [timerState, setTimerState] = useState(() => {
    const saved = loadActiveStudyTimer();
    if (saved && typeof saved === 'object') return saved;
    return {
      mode: 'countdown', // 'countdown' | 'stopwatch'
      targetMins: 25,
      remainingSec: 25 * 60,
      elapsedSec: 0,
      running: false,
      lastTickAt: 0,
      subject: 'DSA'
    };
  });

  // Task State
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('DSA');
  const [taskTargetMins, setTaskTargetMins] = useState('25');
  const [taskFilter, setTaskFilter] = useState('pending');

  // Reminder State
  const [remTitle, setRemTitle] = useState('');
  const [remSubject, setRemSubject] = useState('DSA');
  const [remHour, setRemHour] = useState('19');
  const [remMinute, setRemMinute] = useState('0');
  const [remDaily, setRemDaily] = useState(true);
  const [remDateIso, setRemDateIso] = useState('');

  // Subjects Setup State (both Me & Partner!)
  const [subjectOwnerTab, setSubjectOwnerTab] = useState('me'); // 'me' | 'partner'
  const [newSubjectInput, setNewSubjectInput] = useState('');

  // Quick Quiz State
  const [quizSubject, setQuizSubject] = useState('');
  const [customQuizTopic, setCustomQuizTopic] = useState('');
  const [quizDifficulty, setQuizDifficulty] = useState('medium'); // 'easy' | 'medium' | 'hard'
  const [quizCount, setQuizCount] = useState('5');
  const [quizLoading, setQuizLoading] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  // Manual Learning Log State
  const [logSubject, setLogSubject] = useState('General');
  const [logMins, setLogMins] = useState('30');
  const [logNote, setLogNote] = useState('');

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = coupleState?.profiles?.[me] || {};
  const partnerProfile = coupleState?.profiles?.[partnerKey] || {};
  const myName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (me === 'anuj' ? 'Anvesha' : 'Anuj');
  const mySyncedStudy = coupleState?.studyProgress?.[me] || null;
  const partnerStudy = coupleState?.studyProgress?.[partnerKey] || null;

  useEffect(() => {
    setStudyData(loadStudyData(me));
  }, [me]);

  // If partner entered my subjects remotely before I set mine, hydrate them cleanly!
  useEffect(() => {
    const remoteMine = sanitizeSubjectList(mySyncedStudy?.subjects);
    if (remoteMine.length > 0 && (!studyData.subjects || studyData.subjects.length === 0)) {
      updateStudyData((prev) => {
        if (prev.subjects && prev.subjects.length > 0) return prev;
        return { ...prev, subjects: remoteMine };
      });
    }
  }, [mySyncedStudy?.subjects]);

  const myBgMeta = useMemo(() => getBackgroundMeta(me), [me]);
  const partnerBgMeta = useMemo(() => getBackgroundMeta(partnerKey), [partnerKey]);
  const mySubjects = useMemo(() => sanitizeSubjectList(studyData.subjects), [studyData.subjects]);
  const partnerSubjects = useMemo(() => sanitizeSubjectList(partnerStudy?.subjects), [partnerStudy?.subjects]);

  // Active dropdown pool prioritizes My Subjects, then Partner Subjects, then background-matched picks
  const selectSubjectOptions = useMemo(() => {
    const combined = sanitizeSubjectList([
      ...mySubjects,
      ...partnerSubjects,
      ...(mySubjects.length === 0 ? myBgMeta.suggestions : []),
      'General'
    ]);
    return combined.map((s) => {
      const isPartnerOnly = !mySubjects.some((m) => m.toLowerCase() === s.toLowerCase()) &&
        partnerSubjects.some((p) => p.toLowerCase() === s.toLowerCase());
      return { id: s, label: isPartnerOnly ? `${s} (${partnerName})` : s };
    });
  }, [mySubjects, partnerSubjects, partnerName, myBgMeta.suggestions]);

  const quizSubjectPool = useMemo(() => {
    if (mySubjects.length > 0 || partnerSubjects.length > 0) {
      return sanitizeSubjectList([...mySubjects, ...partnerSubjects]);
    }
    return myBgMeta.suggestions.slice(0, 6);
  }, [mySubjects, partnerSubjects, myBgMeta.suggestions]);

  // Keep active subject defaults synced with user's configured subjects or background
  useEffect(() => {
    const first = mySubjects[0] || myBgMeta.suggestions[0] || partnerSubjects[0] || 'General';
    if (!quizSubject || !quizSubjectPool.includes(quizSubject)) {
      setQuizSubject(quizSubjectPool[0] || first);
    }
    if (!timerState.subject || (mySubjects.length > 0 && timerState.subject === 'DSA' && !mySubjects.includes('DSA'))) {
      setTimerState((p) => ({ ...p, subject: first }));
    }
    if (!taskSubject || (mySubjects.length > 0 && taskSubject === 'DSA' && !mySubjects.includes('DSA'))) {
      setTaskSubject(first);
    }
    if (!remSubject || (mySubjects.length > 0 && remSubject === 'DSA' && !mySubjects.includes('DSA'))) {
      setRemSubject(first);
    }
    if (!logSubject || logSubject === 'General' || (mySubjects.length > 0 && logSubject === 'DSA' && !mySubjects.includes('DSA'))) {
      setLogSubject(first);
    }
  }, [mySubjects, partnerSubjects, quizSubjectPool, myBgMeta.suggestions]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const todayKey = getIstDateKey();
  const stats = useMemo(() => computeStudyStats(studyData, todayKey), [studyData, todayKey]);

  const updateStudyData = (updater) => {
    setStudyData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveStudyData(me, next);
      return next;
    });
  };

  // Sync summarized study progress, subjects, scores & daily heatmap activity to Firestore cleanly
  useEffect(() => {
    savePartnerStudyProgress(me, {
      todayMinutes: stats.todayMinutes,
      totalMinutes: stats.totalMinutes,
      streakDays: stats.streakDays,
      bestStreakDays: stats.bestStreakDays,
      activeDays: stats.activeDays,
      completedTasks: stats.completedTasks,
      totalTasks: stats.totalTasks,
      quizzesTaken: stats.quizzesTaken,
      avgQuizPct: stats.avgQuizPct,
      recentQuizzes: studyData.quizResults || [],
      activeSubject: timerState.subject,
      studyingNow: Boolean(timerState.running),
      subjects: mySubjects,
      dailyActivity: stats.dailyActivity
    }).catch(() => {});
  }, [
    me,
    stats.todayMinutes,
    stats.totalMinutes,
    stats.streakDays,
    stats.bestStreakDays,
    stats.activeDays,
    stats.completedTasks,
    stats.quizzesTaken,
    stats.avgQuizPct,
    stats.dailyActivity,
    studyData.quizResults,
    mySubjects,
    timerState.running,
    timerState.subject
  ]);

  const myRecommendations = useMemo(
    () => getRecommendedQuizzesForPerson(me, mySubjects),
    [me, mySubjects]
  );
  const partnerRecommendations = useMemo(
    () => getRecommendedQuizzesForPerson(partnerKey, partnerSubjects),
    [partnerKey, partnerSubjects]
  );

  const handleAddSubject = async (rawName, targetOwner = subjectOwnerTab) => {
    const clean = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 36);
    if (!clean) return;
    haptic?.(8);
    if (targetOwner === 'partner') {
      const nextPartner = sanitizeSubjectList([...partnerSubjects, clean]);
      await savePartnerStudySubjects(partnerKey, nextPartner).catch(() => {});
      setNewSubjectInput('');
      showToast(`Added "${clean}" for ${partnerName} 📚`);
      return;
    }
    const nextMine = sanitizeSubjectList([...mySubjects, clean]);
    updateStudyData((prev) => ({ ...prev, subjects: nextMine }));
    setNewSubjectInput('');
    setQuizSubject(clean);
    showToast(`Added "${clean}" to your subjects 📚`);
  };

  const handleRemoveSubject = async (subjectName, targetOwner = subjectOwnerTab) => {
    haptic?.(6);
    if (targetOwner === 'partner') {
      const nextPartner = partnerSubjects.filter((s) => s !== subjectName);
      await savePartnerStudySubjects(partnerKey, nextPartner).catch(() => {});
      return;
    }
    const nextMine = mySubjects.filter((s) => s !== subjectName);
    updateStudyData((prev) => ({ ...prev, subjects: nextMine }));
  };

  // Persist + tick Focus Timer accurately based on wall-clock delta
  useEffect(() => {
    saveActiveStudyTimer(timerState);
    if (!timerState.running) return undefined;

    const id = setInterval(() => {
      setTimerState((prev) => {
        if (!prev.running) return prev;
        const now = Date.now();
        const delta = Math.max(1, Math.round((now - (prev.lastTickAt || now)) / 1000));
        if (prev.mode === 'stopwatch') {
          return { ...prev, elapsedSec: prev.elapsedSec + delta, lastTickAt: now };
        }
        const nextRem = Math.max(0, prev.remainingSec - delta);
        const nextElapsed = prev.elapsedSec + delta;
        if (nextRem === 0) {
          // Session finished automatically!
          const minsLogged = Math.max(1, Math.round(nextElapsed / 60) || prev.targetMins);
          const finishedSubject = prev.subject || 'Focus Session';
          queueMicrotask(() => {
            logLearningEntry(finishedSubject, minsLogged, `Completed ${minsLogged}m focus timer`);
            launchConfetti({ particleCount: 36, spread: 60, origin: { y: 0.45 } });
            showInstantNotification('Study session complete! 🎉', `Logged ${minsLogged}m of ${finishedSubject}`);
            showToast(`+${minsLogged}m logged in Learning Tracker 🎉`);
          });
          return {
            ...prev,
            running: false,
            remainingSec: prev.targetMins * 60,
            elapsedSec: 0,
            lastTickAt: 0
          };
        }
        return { ...prev, remainingSec: nextRem, elapsedSec: nextElapsed, lastTickAt: now };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerState.running]);

  const logLearningEntry = (subject, minutes, note = '', kind = 'focus') => {
    const cleanMins = Math.max(1, Number(minutes) || 1);
    const entry = {
      id: `learn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      subject: subject || 'General',
      minutes: cleanMins,
      note: String(note || '').trim(),
      kind,
      dateKey: getIstDateKey(),
      at: Date.now()
    };
    updateStudyData((prev) => ({
      ...prev,
      learningLogs: [entry, ...(prev.learningLogs || [])].slice(0, 180)
    }));
  };

  const handleSelectTimerPreset = (mins) => {
    haptic?.(8);
    if (mins === 0) {
      setTimerState((prev) => ({
        ...prev,
        mode: 'stopwatch',
        targetMins: 0,
        remainingSec: 0,
        elapsedSec: 0,
        running: false,
        lastTickAt: 0
      }));
      return;
    }
    setTimerState((prev) => ({
      ...prev,
      mode: 'countdown',
      targetMins: mins,
      remainingSec: mins * 60,
      elapsedSec: 0,
      running: false,
      lastTickAt: 0
    }));
  };

  const handleCompleteTimerEarly = () => {
    haptic?.(10);
    const minsLogged = Math.max(1, Math.round(timerState.elapsedSec / 60));
    logLearningEntry(timerState.subject, minsLogged, `Focused ${minsLogged}m on ${timerState.subject}`);
    showToast(`Saved ${minsLogged}m to Learning Tracker ✓`);
    setTimerState((prev) => ({
      ...prev,
      running: false,
      remainingSec: prev.mode === 'countdown' ? prev.targetMins * 60 : 0,
      elapsedSec: 0,
      lastTickAt: 0
    }));
  };

  const handleAddTask = (e) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    haptic?.(8);
    const nextTask = {
      id: `stask-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: clean,
      subject: taskSubject,
      targetMins: Number(taskTargetMins) || 25,
      done: false,
      createdAt: Date.now()
    };
    updateStudyData((prev) => ({ ...prev, tasks: [nextTask, ...(prev.tasks || [])] }));
    setTaskTitle('');
    showToast('Study task added 📚');
  };

  const handleToggleTask = (task) => {
    haptic?.(10);
    const nextDone = !task.done;
    updateStudyData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, done: nextDone, completedAt: nextDone ? Date.now() : null } : t))
    }));
    if (nextDone) {
      logLearningEntry(task.subject, task.targetMins || 15, `Completed task: ${task.title}`, 'task');
      showToast(`Completed & logged +${task.targetMins || 15}m ✓`);
    }
  };

  const handleDeleteTask = (id) => {
    haptic?.(6);
    updateStudyData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
  };

  const handleAddReminder = async (e) => {
    e.preventDefault();
    const clean = remTitle.trim();
    if (!clean) return;
    haptic?.(8);
    const rem = {
      id: `srem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: clean,
      subject: remSubject,
      hour: Number(remHour) || 19,
      minute: Number(remMinute) || 0,
      repeatDaily: remDaily,
      dateIso: remDaily ? '' : (remDateIso || todayKey),
      enabled: true,
      createdAt: Date.now()
    };
    const nextReminders = [rem, ...(studyData.reminders || [])];
    updateStudyData((prev) => ({ ...prev, reminders: nextReminders }));
    await scheduleStudyReminders(nextReminders);
    setRemTitle('');
    showToast('Study reminder scheduled 🔔');
  };

  const handleToggleReminder = async (id) => {
    haptic?.(6);
    const nextReminders = (studyData.reminders || []).map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    updateStudyData((prev) => ({ ...prev, reminders: nextReminders }));
    await scheduleStudyReminders(nextReminders);
  };

  const handleDeleteReminder = async (id) => {
    haptic?.(6);
    const nextReminders = (studyData.reminders || []).filter((r) => r.id !== id);
    updateStudyData((prev) => ({ ...prev, reminders: nextReminders }));
    await scheduleStudyReminders(nextReminders);
  };

  const handleStartQuiz = async () => {
    if (quizLoading) return;
    haptic?.(10);
    const chosenSubject = quizSubject || mySubjects[0] || partnerSubjects[0] || 'General';
    const subTopic = customQuizTopic.trim();
    setQuizLoading(true);
    setActiveQuiz(null);
    setQuizIdx(0);
    setSelectedOpt(null);
    setQuizScore(0);
    setQuizFinished(false);
    try {
      const res = await generateStudyQuickQuiz({
        subject: chosenSubject,
        topic: subTopic || chosenSubject,
        difficulty: quizDifficulty,
        count: Number(quizCount) || 5
      });
      setActiveQuiz(res);
    } finally {
      setQuizLoading(false);
    }
  };

  const handleAnswerQuiz = (optIndex) => {
    if (selectedOpt !== null || !activeQuiz) return;
    const currentQ = activeQuiz.questions[quizIdx];
    const correct = optIndex === currentQ.correctIndex;
    haptic?.(correct ? 12 : 6);
    setSelectedOpt(optIndex);
    if (correct) setQuizScore((s) => s + 1);
  };

  const handleNextQuizQuestion = () => {
    if (!activeQuiz) return;
    haptic?.(6);
    if (quizIdx + 1 >= activeQuiz.questions.length) {
      setQuizFinished(true);
      const total = activeQuiz.questions.length;
      const pct = Math.round((quizScore / Math.max(1, total)) * 100);
      const diffLabel = (activeQuiz.difficulty || 'medium').toUpperCase();
      const entry = {
        id: `quiz-${Date.now()}`,
        subject: activeQuiz.subject || activeQuiz.topic,
        topic: activeQuiz.topic,
        difficulty: activeQuiz.difficulty || 'medium',
        score: quizScore,
        total,
        pct,
        dateKey: getIstDateKey(),
        at: Date.now()
      };
      updateStudyData((prev) => ({
        ...prev,
        quizResults: [entry, ...(prev.quizResults || [])].slice(0, 60)
      }));
      logLearningEntry(
        activeQuiz.subject || activeQuiz.topic,
        10,
        `${diffLabel} Quiz (${activeQuiz.topic}): ${quizScore}/${total} (${pct}%)`,
        'quiz'
      );
      if (pct >= 80) launchConfetti({ particleCount: 28, spread: 50, origin: { y: 0.45 } });
      showToast(`Quiz saved: ${quizScore}/${total} (${pct}%) 🧠`);
    } else {
      setQuizIdx((i) => i + 1);
      setSelectedOpt(null);
    }
  };

  const handleSaveManualLog = (e) => {
    e.preventDefault();
    if (!logNote.trim()) return;
    haptic?.(8);
    logLearningEntry(logSubject, Number(logMins) || 20, logNote.trim(), 'journal');
    setLogNote('');
    showToast('Learning saved to tracker ✍️');
  };

  const filteredTasks = useMemo(() => {
    const list = studyData.tasks || [];
    if (taskFilter === 'pending') return list.filter((t) => !t.done);
    if (taskFilter === 'done') return list.filter((t) => t.done);
    return list;
  }, [studyData.tasks, taskFilter]);

  const subjectBars = useMemo(() => {
    const entries = Object.entries(stats.bySubject).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    return entries.map(([subj, mins]) => ({ subj, mins, pct: Math.round((mins / maxVal) * 100) }));
  }, [stats.bySubject]);

  const showSection = (name) => sectionFilter === 'all' || sectionFilter === name;

  return (
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]">
      {/* Header */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex min-h-[40px] w-full max-w-6xl items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <StudyBook3D className="h-7 w-7 shrink-0" active />
            <h1 className="font-editorial m-0 truncate text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Study
            </h1>
            <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
              <StudyFlame3D className="h-4 w-4" active={stats.streakDays > 0} />
              <span>{stats.streakDays}d · {stats.todayMinutes}m</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              onOpenSettings?.();
            }}
            aria-label="Open profile and settings"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] p-0 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95 cursor-pointer sm:w-auto sm:gap-2 sm:py-1 sm:pr-3 sm:pl-1.5"
          >
            <AvatarChip
              src={myProfile.avatarUrl}
              name={myName}
              size="h-7 w-7"
              textSize="text-[10px]"
              isPartner={me === 'anvesha'}
            />
            <span className="hidden sm:inline">{myName}</span>
          </button>
        </div>

        {/* Section Filter Pills */}
        <div className="no-scrollbar mx-auto mt-2.5 flex w-full max-w-6xl items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'partner', label: 'Scores & Tests' },
            { id: 'quiz', label: 'Quick Quiz' },
            { id: 'timer', label: 'Focus Time' },
            { id: 'tasks', label: 'Tasks & Reminders' },
            { id: 'track', label: 'Streak & Track' }
          ].map((pill) => {
            const active = sectionFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  haptic?.(5);
                  setSectionFilter(pill.id);
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            {...M3_TOAST_MOTION}
            className="pointer-events-none fixed top-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4.5 py-2 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Content */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 300))}
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+106px)] md:px-6 md:pt-5 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          {/* 0. My & Partner Subjects Manager (B.Tech & Commerce Aware) */}
          <motion.div {...m3CardProps(0)} className="app-card-strong relative overflow-hidden p-4.5 md:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                  <StudyCap3D className="h-7 w-7" active />
                </span>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {myBgMeta.label} &amp; {partnerBgMeta.label} syllabus
                  </div>
                  <h2 className="m-0 text-[15px] font-semibold">
                    {myName} &amp; {partnerName}&apos;s Subjects
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
                {[
                  { id: 'me', label: `${myName} · ${myBgMeta.label} (${mySubjects.length})` },
                  { id: 'partner', label: `${partnerName} · ${partnerBgMeta.label} (${partnerSubjects.length})` }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      haptic?.(5);
                      setSubjectOwnerTab(tab.id);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      subjectOwnerTab === tab.id
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const viewingPartner = subjectOwnerTab === 'partner';
              const activeList = viewingPartner ? partnerSubjects : mySubjects;
              const ownerLabel = viewingPartner ? partnerName : myName;
              const activeBg = viewingPartner ? partnerBgMeta : myBgMeta;
              const remainingSuggestions = activeBg.suggestions.filter(
                (s) => !activeList.some((x) => x.toLowerCase() === s.toLowerCase())
              );

              return (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {activeList.length > 0 ? (
                      activeList.map((subj) => (
                        <span
                          key={`${subjectOwnerTab}-${subj}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/35 bg-[var(--accent-tint)] px-3 py-1 text-[12px] font-semibold text-[var(--accent)]"
                        >
                          <span>{subj}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSubject(subj, subjectOwnerTab)}
                            aria-label={`Remove ${subj}`}
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10 cursor-pointer"
                          >
                            <X className="h-3 w-3" weight="bold" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <p className="m-0 py-1 text-[12px] text-[var(--text-muted)]">
                        No subjects added for {ownerLabel} yet — type below or tap a quick suggestion so timer, tasks &amp; Groq quizzes adapt!
                      </p>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAddSubject(newSubjectInput, subjectOwnerTab);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={newSubjectInput}
                      onChange={(e) => setNewSubjectInput(e.target.value)}
                      placeholder={`Add ${ownerLabel}'s subject (e.g. Organic Chemistry, Polity, React)…`}
                      className="app-input h-9.5 min-w-0 flex-1 px-3 text-[12.5px] focus:outline-none select-text"
                    />
                    <button
                      type="submit"
                      disabled={!newSubjectInput.trim()}
                      className="inline-flex h-9.5 shrink-0 items-center gap-1 rounded-2xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] disabled:opacity-45 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" weight="bold" />
                      <span>Add</span>
                    </button>
                  </form>

                  {remainingSuggestions.length > 0 && (
                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5">
                      <span className="shrink-0 text-[10.5px] font-medium text-[var(--text-muted)]">
                        {activeBg.label} picks:
                      </span>
                      {remainingSuggestions.slice(0, 8).map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => handleAddSubject(sug, subjectOwnerTab)}
                          className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          + {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.div>

          {/* 0a. Partner Scoreboard, Scores Comparison & Shared Tests */}
          {(showSection('partner') || showSection('quiz')) && (
            <motion.div {...m3CardProps(0)} className="md:col-span-2">
              <PartnerQuizHub
                me={me}
                myName={myName}
                partnerName={partnerName}
                myAvatar={myProfile.avatarUrl}
                partnerAvatar={partnerProfile.avatarUrl}
                myStats={stats}
                myQuizzes={studyData.quizResults || []}
                mySubjects={mySubjects}
                partnerStudy={partnerStudy}
                challenges={coupleState?.studyChallenges || []}
                onCompleteChallengeLocal={({ challenge, score, total, pct }) => {
                  const entry = {
                    id: `quiz-${Date.now()}`,
                    subject: challenge.subject || 'General',
                    topic: challenge.title || challenge.subject,
                    difficulty: challenge.difficulty || 'medium',
                    score,
                    total,
                    pct,
                    dateKey: getIstDateKey(),
                    at: Date.now()
                  };
                  updateStudyData((prev) => ({
                    ...prev,
                    quizResults: [entry, ...(prev.quizResults || [])].slice(0, 60)
                  }));
                  logLearningEntry(
                    challenge.subject || 'General',
                    10,
                    `Partner Test (${challenge.fromName}): ${score}/${total} (${pct}%)`,
                    'quiz'
                  );
                }}
                onToast={showToast}
                haptic={haptic}
              />
            </motion.div>
          )}

          {/* 0b. LeetCode-Style Green Study Streak Heatmap */}
          {showSection('track') && (
            <motion.div {...m3CardProps(0)} className="md:col-span-2">
              <StudyHeatmap
                myName={myName}
                partnerName={partnerName}
                myDailyActivity={stats.dailyActivity}
                partnerDailyActivity={partnerStudy?.dailyActivity || null}
                haptic={haptic}
              />
            </motion.div>
          )}

          {/* 1. Audio-Only YouTube Study Music Player (Always handy) */}
          <motion.div {...m3CardProps(1)} className="md:col-span-2">
            <StudyMusicPlayer
              tracks={studyData.tracks}
              isOnline={isOnline}
              haptic={haptic}
              onAddTrack={(trk) => {
                updateStudyData((prev) => ({ ...prev, tracks: [...(prev.tracks || []), trk] }));
                showToast(`Added "${trk.title}" 🎵`);
              }}
              onDeleteTrack={(id) => {
                updateStudyData((prev) => ({
                  ...prev,
                  tracks: (prev.tracks || []).filter((t) => t.id !== id)
                }));
              }}
            />
          </motion.div>

          {/* 2. Study Time (Focus Timer + Stopwatch + Partner Study Sync) */}
          {showSection('timer') && (
            <motion.div {...m3CardProps(1)} className="app-card-strong relative overflow-hidden p-4.5">
              <CardArtwork src="/us-cards/hero.webp" opacity={0.18} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                      <StudyTimer3D className="h-7 w-7" active={timerState.running} />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Study time
                      </div>
                      <h2 className="m-0 text-[15px] font-semibold">Focus Timer</h2>
                    </div>
                  </div>
                  {partnerStudy && (
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                      {partnerName}: {partnerStudy.studyingNow ? `Studying ${partnerStudy.activeSubject || ''} 📚` : `${partnerStudy.todayMinutes || 0}m today`}
                    </span>
                  )}
                </div>

                {/* Preset Pills */}
                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                  {PRESET_DURATIONS.map((p) => {
                    const active = p.mins === 0 ? timerState.mode === 'stopwatch' : (timerState.mode === 'countdown' && timerState.targetMins === p.mins);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectTimerPreset(p.mins)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {/* Big Timer Readout */}
                <div className="app-well flex flex-col items-center py-5 text-center">
                  <div className="font-mono-num text-[42px] font-semibold tracking-tight text-[var(--text-primary)]">
                    {timerState.mode === 'stopwatch'
                      ? formatTimerClock(timerState.elapsedSec)
                      : formatTimerClock(timerState.remainingSec)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[var(--text-muted)]">
                    Topic: <span className="font-semibold text-[var(--accent)]">{timerState.subject}</span>
                    {timerState.running ? ' · Focusing now…' : ''}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(10);
                        setTimerState((prev) => ({
                          ...prev,
                          running: !prev.running,
                          lastTickAt: !prev.running ? Date.now() : 0
                        }));
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95 cursor-pointer"
                    >
                      {timerState.running ? <Pause className="h-4 w-4" weight="fill" /> : <Play className="h-4 w-4" weight="fill" />}
                      <span>{timerState.running ? 'Pause' : 'Start Focus'}</span>
                    </button>

                    {timerState.elapsedSec >= 30 && (
                      <button
                        type="button"
                        onClick={handleCompleteTimerEarly}
                        className="inline-flex h-10 items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--surface-card)] px-3.5 text-[12px] font-semibold text-[var(--accent)] cursor-pointer active:scale-95"
                      >
                        <CheckCircle className="h-4 w-4" weight="fill" />
                        <span>Finish &amp; Save</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSelectTimerPreset(timerState.mode === 'stopwatch' ? 0 : timerState.targetMins)}
                      aria-label="Reset timer"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] cursor-pointer"
                    >
                      <ArrowClockwise className="h-4 w-4" weight="bold" />
                    </button>
                  </div>
                </div>

                {/* Subject & Custom Duration */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <InAppSelect
                    value={timerState.subject}
                    options={selectSubjectOptions}
                    onChange={(nextSubj) => setTimerState((p) => ({ ...p, subject: nextSubj }))}
                    title="Select focus topic"
                    onHaptic={haptic}
                    className="h-9.5 px-3 text-[12px]"
                  />
                  <InAppSelect
                    value={String(timerState.targetMins || 25)}
                    options={CUSTOM_MINUTE_OPTIONS}
                    onChange={(val) => handleSelectTimerPreset(Number(val))}
                    title="Custom focus duration"
                    onHaptic={haptic}
                    className="h-9.5 px-3 text-[12px]"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* 3. Quick Quiz ("Quick Quess") */}
          {showSection('quiz') && (
            <motion.div {...m3CardProps(2)} className="app-card relative overflow-hidden p-4.5">
              <CardArtwork src="/us-cards/question.webp" opacity={0.18} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                      <StudyQuizBrain3D className="h-7 w-7" active={quizLoading || Boolean(activeQuiz)} />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Groq AI Practice
                      </div>
                      <h2 className="m-0 text-[15px] font-semibold">Quick Quiz</h2>
                    </div>
                  </div>
                  <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                    Avg {stats.avgQuizPct}%
                  </span>
                </div>

                {!activeQuiz ? (
                  <div className="space-y-3">
                    {/* Background-Matched Recommendations */}
                    <div className="app-well space-y-2 p-2.5">
                      <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                        <span>Recommended for {myName} ({myBgMeta.label})</span>
                        <span className="text-[var(--text-muted)]">Tap to apply</span>
                      </div>
                      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                        {myRecommendations.map((rec) => (
                          <button
                            key={`rec-me-${rec.subject}-${rec.topic}`}
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              setQuizSubject(rec.subject);
                              setCustomQuizTopic(rec.topic);
                              setQuizDifficulty(rec.difficulty || 'medium');
                            }}
                            className="shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-left transition active:scale-95 cursor-pointer"
                          >
                            <div className="text-[11px] font-semibold text-[var(--text-primary)]">{rec.subject}</div>
                            <div className="max-w-[140px] truncate text-[10px] text-[var(--text-muted)]">{rec.topic}</div>
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between pt-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        <span>Try {partnerName}&apos;s ({partnerBgMeta.label}) topics</span>
                      </div>
                      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                        {partnerRecommendations.slice(0, 4).map((rec) => (
                          <button
                            key={`rec-pt-${rec.subject}-${rec.topic}`}
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              setQuizSubject(rec.subject);
                              setCustomQuizTopic(rec.topic);
                              setQuizDifficulty(rec.difficulty || 'medium');
                            }}
                            className="shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-left transition active:scale-95 cursor-pointer"
                          >
                            <div className="text-[11px] font-semibold text-[var(--text-primary)]">{rec.subject}</div>
                            <div className="max-w-[140px] truncate text-[10px] text-[var(--text-muted)]">{rec.topic}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* My & Partner Subjects Picker */}
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        {mySubjects.length > 0 ? `${myName}'s subjects` : `${myBgMeta.label} subjects`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(mySubjects.length > 0 ? mySubjects : myBgMeta.suggestions.slice(0, 6)).map((subj) => (
                          <button
                            key={`my-${subj}`}
                            type="button"
                            onClick={() => {
                              haptic?.(5);
                              setQuizSubject(subj);
                            }}
                            className={`rounded-full px-3 py-1 text-[11.5px] font-medium cursor-pointer ${
                              quizSubject === subj
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold'
                                : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
                            }`}
                          >
                            {subj}
                          </button>
                        ))}
                      </div>

                      {partnerSubjects.length > 0 && (
                        <>
                          <div className="pt-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                            {partnerName}&apos;s subjects
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {partnerSubjects.map((subj) => (
                              <button
                                key={`pt-${subj}`}
                                type="button"
                                onClick={() => {
                                  haptic?.(5);
                                  setQuizSubject(subj);
                                }}
                                className={`rounded-full px-3 py-1 text-[11.5px] font-medium cursor-pointer ${
                                  quizSubject === subj
                                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold'
                                    : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
                                }`}
                              >
                                {subj}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Difficulty & Question Count */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
                        {[
                          { id: 'easy', label: 'Easy' },
                          { id: 'medium', label: 'Medium' },
                          { id: 'hard', label: 'Hard' }
                        ].map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              haptic?.(5);
                              setQuizDifficulty(d.id);
                            }}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              quizDifficulty === d.id
                                ? d.id === 'hard'
                                  ? 'bg-rose-500 text-white'
                                  : d.id === 'easy'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
                        {['5', '8'].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              haptic?.(4);
                              setQuizCount(cnt);
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              quizCount === cnt
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {cnt} Qs
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customQuizTopic}
                        onChange={(e) => setCustomQuizTopic(e.target.value)}
                        placeholder={`Optional chapter in ${quizSubject || 'subject'}…`}
                        className="app-input h-10 min-w-0 flex-1 px-3 text-[12.5px] focus:outline-none select-text"
                      />
                      <button
                        type="button"
                        disabled={quizLoading}
                        onClick={handleStartQuiz}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95 cursor-pointer disabled:opacity-60"
                      >
                        <Sparkle className={`h-4 w-4 ${quizLoading ? 'animate-spin' : ''}`} weight="fill" />
                        <span>{quizLoading ? 'Generating…' : 'Groq Quiz'}</span>
                      </button>
                    </div>
                  </div>
                ) : quizFinished ? (
                  <div className="app-well space-y-3 p-4 text-center">
                    <div className="text-[28px] font-semibold text-[var(--accent)]">
                      {quizScore} / {activeQuiz.questions.length}
                    </div>
                    <p className="m-0 text-[12.5px] text-[var(--text-muted)]">
                      {activeQuiz.topic} · {(activeQuiz.difficulty || 'medium').toUpperCase()} ({activeQuiz.source === 'groq' ? 'Groq AI' : 'Offline'}) · Saved!
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveQuiz(null)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer"
                    >
                      Play another quiz
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      <span>
                        {activeQuiz.topic} ·{' '}
                        <span className="uppercase text-[var(--accent)]">
                          {activeQuiz.difficulty || 'medium'}
                        </span>
                        {' · '}Q{quizIdx + 1}/{activeQuiz.questions.length}
                      </span>
                      <span className="rounded-full bg-[var(--surface-well)] px-2 py-0.5 text-[10px]">
                        {activeQuiz.source === 'groq' ? 'Groq AI' : 'Offline'} · {quizScore} pts
                      </span>
                    </div>
                    <div className="app-well p-3.5 text-[13.5px] font-medium leading-snug text-[var(--text-primary)]">
                      {activeQuiz.questions[quizIdx].question}
                    </div>
                    <div className="space-y-1.5">
                      {activeQuiz.questions[quizIdx].options.map((opt, idx) => {
                        const isPicked = selectedOpt === idx;
                        const isCorrect = idx === activeQuiz.questions[quizIdx].correctIndex;
                        const revealed = selectedOpt !== null;
                        let styleClass = 'border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]';
                        if (revealed && isCorrect) {
                          styleClass = 'border-emerald-500/60 bg-emerald-500/15 text-[var(--status-success)] font-semibold';
                        } else if (revealed && isPicked && !isCorrect) {
                          styleClass = 'border-rose-500/60 bg-rose-500/15 text-[var(--status-danger)]';
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={revealed}
                            onClick={() => handleAnswerQuiz(idx)}
                            className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] transition cursor-pointer ${styleClass}`}
                          >
                            <span>{opt}</span>
                            {revealed && isCorrect && <Check className="h-4 w-4 shrink-0" weight="bold" />}
                          </button>
                        );
                      })}
                    </div>
                    {selectedOpt !== null && (
                      <div className="space-y-2">
                        {activeQuiz.questions[quizIdx].explanation && (
                          <p className="m-0 rounded-xl bg-[var(--surface-well)] px-3 py-2 text-[11.5px] text-[var(--text-muted)]">
                            💡 {activeQuiz.questions[quizIdx].explanation}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleNextQuizQuestion}
                          className="h-10 w-full rounded-2xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] cursor-pointer"
                        >
                          {quizIdx + 1 >= activeQuiz.questions.length ? 'Finish & Save Score' : 'Next Question →'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 4. Study Tasks */}
          {showSection('tasks') && (
            <motion.div {...m3CardProps(3)} className="app-card relative overflow-hidden p-4.5">
              <CardArtwork src="/us-cards/bucket.webp" opacity={0.18} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                      <StudyChecklist3D className="h-7 w-7" active />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Study checklist
                      </div>
                      <h2 className="m-0 text-[15px] font-semibold">Study Tasks</h2>
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)]">
                    {stats.completedTasks}/{stats.totalTasks} done
                  </span>
                </div>

                <div className="mb-2.5 flex gap-1.5">
                  {[
                    { id: 'pending', label: 'Pending' },
                    { id: 'done', label: 'Completed' },
                    { id: 'all', label: 'All' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTaskFilter(f.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        taskFilter === f.id
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="mb-3 max-h-60 space-y-2 overflow-y-auto pr-0.5">
                  {filteredTasks.length > 0 ? (
                    filteredTasks.map((task) => (
                      <div
                        key={task.id}
                        className="app-well flex items-center justify-between gap-2.5 px-3 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        >
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              task.done
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'border-[var(--border-strong)] text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" weight="bold" />
                          </span>
                          <div className="min-w-0">
                            <div className={`truncate text-[13px] font-medium ${task.done ? 'line-through text-[var(--text-muted)]' : ''}`}>
                              {task.title}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)]">
                              {task.subject} · {task.targetMins || 25}m
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id)}
                          aria-label="Delete study task"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="m-0 py-3 text-center text-[12px] text-[var(--text-muted)]">
                      No tasks in this view. Add a study goal below!
                    </p>
                  )}
                </div>

                <form onSubmit={handleAddTask} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="Add study task (e.g. Solve 3 graph problems)…"
                      className="app-input h-10 min-w-0 flex-1 px-3 text-[12.5px] focus:outline-none select-text"
                    />
                    <button
                      type="submit"
                      disabled={!taskTitle.trim()}
                      aria-label="Add study task"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-45 cursor-pointer"
                    >
                      <Plus className="h-4.5 w-4.5" weight="bold" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <InAppSelect
                      value={taskSubject}
                      options={selectSubjectOptions}
                      onChange={setTaskSubject}
                      title="Task subject"
                      onHaptic={haptic}
                      className="h-9 px-3 text-[11.5px]"
                    />
                    <InAppSelect
                      value={taskTargetMins}
                      options={CUSTOM_MINUTE_OPTIONS}
                      onChange={setTaskTargetMins}
                      title="Target study minutes"
                      onHaptic={haptic}
                      className="h-9 px-3 text-[11.5px]"
                    />
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* 5. Study Reminders */}
          {showSection('tasks') && (
            <motion.div {...m3CardProps(4)} className="app-card relative overflow-hidden p-4.5">
              <CardArtwork src="/us-cards/alarm.webp" opacity={0.18} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                      <StudyBell3D className="h-7 w-7" active />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Schedule &amp; alerts
                      </div>
                      <h2 className="m-0 text-[15px] font-semibold">Study Reminders</h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      haptic?.(10);
                      await sendCouplePing(me, `Study check-in time 📚 Let's focus together!`).catch(() => {});
                      showToast(`Reminded ${partnerName} to study 📚`);
                    }}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--accent)] cursor-pointer active:scale-95"
                  >
                    Nudge {partnerName}
                  </button>
                </div>

                <div className="mb-3 max-h-52 space-y-2 overflow-y-auto pr-0.5">
                  {(studyData.reminders || []).length > 0 ? (
                    studyData.reminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="app-well flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className={`truncate text-[13px] font-semibold ${!rem.enabled ? 'opacity-55' : ''}`}>
                            {rem.title}
                          </div>
                          <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                            <Clock className="mr-1 inline h-3 w-3" />
                            {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')} · {rem.repeatDaily ? 'Daily' : rem.dateIso} · {rem.subject}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleReminder(rem.id)}
                          className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer ${
                            rem.enabled
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)]'
                          }`}
                        >
                          {rem.enabled ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(rem.id)}
                          aria-label="Delete reminder"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="m-0 py-3 text-center text-[12px] text-[var(--text-muted)]">
                      No study reminders yet. Schedule one below!
                    </p>
                  )}
                </div>

                <form onSubmit={handleAddReminder} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                      placeholder="Reminder title (e.g. Revise OS notes)…"
                      className="app-input h-10 min-w-0 flex-1 px-3 text-[12.5px] focus:outline-none select-text"
                    />
                    <button
                      type="submit"
                      disabled={!remTitle.trim()}
                      aria-label="Add study reminder"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-45 cursor-pointer"
                    >
                      <Plus className="h-4.5 w-4.5" weight="bold" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <InAppSelect
                      value={remHour}
                      options={HOUR_OPTIONS}
                      onChange={setRemHour}
                      title="Reminder hour"
                      onHaptic={haptic}
                      className="h-9 px-2.5 text-[11.5px]"
                    />
                    <InAppSelect
                      value={remMinute}
                      options={MIN_OPTIONS}
                      onChange={setRemMinute}
                      title="Reminder minute"
                      onHaptic={haptic}
                      className="h-9 px-2.5 text-[11.5px]"
                    />
                    <InAppSelect
                      value={remSubject}
                      options={selectSubjectOptions}
                      onChange={setRemSubject}
                      title="Reminder subject"
                      onHaptic={haptic}
                      className="h-9 px-2.5 text-[11.5px]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1">
                    <label className="flex items-center gap-2 text-[11.5px] text-[var(--text-muted)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={remDaily}
                        onChange={(e) => setRemDaily(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--accent)]"
                      />
                      <span>Repeat every day</span>
                    </label>
                    {!remDaily && (
                      <InAppDatePicker
                        value={remDateIso}
                        onChange={setRemDateIso}
                        title="Reminder date"
                        placeholder="Pick date"
                        onHaptic={haptic}
                        className="h-8.5 px-2.5 text-[11px]"
                      />
                    )}
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* 6. Learning Progress Tracker */}
          {showSection('track') && (
            <motion.div {...m3CardProps(5)} className="app-card relative overflow-hidden p-4.5 md:col-span-2">
              <CardArtwork src="/us-cards/lovenotes.webp" opacity={0.16} />
              <div className="relative z-10">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
                      <StudyBook3D className="h-7 w-7" active />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Saved progress
                      </div>
                      <h2 className="m-0 text-[15px] font-semibold">Learning Tracker</h2>
                    </div>
                  </div>

                  <div className="font-mono-num flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className="rounded-full bg-[var(--surface-well)] px-2.5 py-1 text-[var(--accent)]">
                      Total: {stats.totalMinutes}m
                    </span>
                    <span className="rounded-full bg-[var(--surface-well)] px-2.5 py-1 text-[var(--text-primary)]">
                      Quizzes: {stats.quizzesTaken} ({stats.avgQuizPct}%)
                    </span>
                  </div>
                </div>

                {/* Subject Breakdown Bars */}
                {subjectBars.length > 0 && (
                  <div className="app-well mb-3 space-y-2 p-3">
                    {subjectBars.map((item) => (
                      <div key={item.subj} className="space-y-1">
                        <div className="flex justify-between text-[11.5px] font-medium">
                          <span>{item.subj}</span>
                          <span className="font-mono-num text-[var(--text-muted)]">{item.mins} mins</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-card)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                            style={{ width: `${Math.max(8, item.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Log What You Learned Form */}
                <form onSubmit={handleSaveManualLog} className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[auto_auto_1fr_auto]">
                  <InAppSelect
                    value={logSubject}
                    options={selectSubjectOptions}
                    onChange={setLogSubject}
                    title="Topic learned"
                    onHaptic={haptic}
                    className="h-10 px-3 text-[12px]"
                  />
                  <InAppSelect
                    value={logMins}
                    options={CUSTOM_MINUTE_OPTIONS}
                    onChange={setLogMins}
                    title="Time spent"
                    onHaptic={haptic}
                    className="h-10 px-3 text-[12px]"
                  />
                  <input
                    type="text"
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="What did you learn today? (e.g. Binary Search trees)…"
                    className="app-input h-10 min-w-0 px-3 text-[12.5px] focus:outline-none select-text"
                  />
                  <button
                    type="submit"
                    disabled={!logNote.trim()}
                    className="h-10 rounded-2xl bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-ink)] disabled:opacity-45 cursor-pointer"
                  >
                    Save Log
                  </button>
                </form>

                {/* Recent Learning Timeline */}
                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {(studyData.learningLogs || []).length > 0 ? (
                    studyData.learningLogs.slice(0, 20).map((item) => (
                      <div
                        key={item.id}
                        className="app-well flex items-start justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                            {item.subject} · <span className="text-[var(--accent)]">{item.minutes}m</span>
                          </div>
                          {item.note && (
                            <p className="m-0 mt-0.5 text-[12px] text-[var(--text-muted)]">
                              {item.note}
                            </p>
                          )}
                        </div>
                        <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--text-muted)]">
                          {item.dateKey}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="m-0 py-3 text-center text-[12px] text-[var(--text-muted)]">
                      Complete a Focus Timer, Task, Quick Quiz, or save a note above to build your learning track!
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </PullToRefresh>
    </section>
  );
}
