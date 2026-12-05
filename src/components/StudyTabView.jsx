import './editorial.css';
import './study.css';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle,
  CaretDown,
  Clock,
  Plus,
  Sparkle,
  Trash,
  X
} from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import StudyIcon from './study/StudyIcon.jsx';
import { useSectionSwipe } from './gestures/GesturePrimitives.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import { InAppDatePicker } from './ui/InAppDatePicker.jsx';
import { InAppSelect } from './ui/InAppSelect.jsx';
import PartnerQuizHub from './PartnerQuizHub.jsx';
import StudyHeatmap from './StudyHeatmap.jsx';
import StudyMusicPlayer from './StudyMusicPlayer.jsx';
import StudyWalkthroughModal from './StudyWalkthroughModal.jsx';
import { FocusTimerCard } from './study/FocusTimerCard.jsx';
import StudyDashboard from './study/StudyDashboard.jsx';
import { m3CardProps, M3_TOAST_MOTION } from '../utils/androidMotion.js';
import { launchConfetti } from '../utils/confetti.js';
import { getIstDateKey } from '../utils/istTime.js';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import { scheduleStudyReminders } from '../utils/notifications.js';
import { generateStudyQuickQuiz } from '../services/groq.js';
import {
  savePartnerStudyProgress,
  sendCouplePing
} from '../services/firestore.js';
import { StudyRepo } from '../services/offline/index.js';
import {
  computeStudyStats,
  getBackgroundMeta,
  getRecommendedQuizzesForPerson,
  loadStudyData,
  sanitizeSubjectList,
  saveStudyData
} from '../utils/studyStorage.js';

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

const STUDY_SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'journal' },
  { id: 'focus', label: 'Focus', icon: 'timer' },
  { id: 'practice', label: 'Practice', icon: 'quiz' }
];

const QUIZ_DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' }
];

const QUIZ_COUNTS = [
  { id: '5', label: '5 questions' },
  { id: '8', label: '8 questions' }
];

function StudyDisclosure({ title, icon, detail, onOpen, notificationAnchor, children }) {
  return (
    <details className="study-card study-disclosure" data-notification-anchor={notificationAnchor} onToggle={(event) => {
      if (event.currentTarget.open) onOpen?.();
    }}>
      <summary>
        <StudyIcon name={icon} className="study-disclosure-icon" />
        <span>{title}</span>
        {detail && <small>{detail}</small>}
        <CaretDown size={16} aria-hidden="true" />
      </summary>
      <div className="study-disclosure-content">{children}</div>
    </details>
  );
}

const StudyTabView = memo(function StudyTabView({
  me,
  notificationFocus,
  coupleState,
  onOpenSettings,
  isOnline = true,
  haptic
}) {
  const [studyData, setStudyData] = useState(() => loadStudyData(me));
  const [navigation, setNavigation] = useState({ section: 'dashboard' });
  const workspaceRef = useRef(null);
  const studyNotice = ['study', 'study-reminder', 'study-tests'].includes(notificationFocus?.target) ? notificationFocus : null;
  useEffect(() => {
    if (studyNotice) setNavigation({ section: studyNotice.target === 'study-tests' ? 'practice' : 'focus' });
  }, [studyNotice]);
  useNotificationHighlight(studyNotice, studyNotice?.target, workspaceRef);
  const [toast, setToast] = useState('');
  const [tourOpen, setTourOpen] = useState(false);
  const [musicOpened, setMusicOpened] = useState(false);

  // Synced Focus Timer summary (actual tick interval isolated inside FocusTimerCard)
  const [focusStatus, setFocusStatus] = useState({ running: false, subject: 'DSA' });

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

  // Personal Subjects Setup State (strictly isolated to active user!)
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
    setTourOpen(false);
    setMusicOpened(false);
    let alive = true;
    StudyRepo.getByRole(me)
      .then((stored) => {
        if (!alive || !stored || typeof stored !== 'object') return;
        setStudyData((prev) => {
          const merged = {
            ...prev,
            ...stored,
            tasks: Array.isArray(stored.tasks) && stored.tasks.length >= (prev.tasks?.length || 0) ? stored.tasks : prev.tasks,
            reminders: Array.isArray(stored.reminders) && stored.reminders.length >= (prev.reminders?.length || 0) ? stored.reminders : prev.reminders,
            learningLogs: Array.isArray(stored.learningLogs) && stored.learningLogs.length >= (prev.learningLogs?.length || 0) ? stored.learningLogs : prev.learningLogs,
            quizResults: Array.isArray(stored.quizResults) && stored.quizResults.length >= (prev.quizResults?.length || 0) ? stored.quizResults : prev.quizResults
          };
          saveStudyData(me, merged);
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [me]);

  const myBgMeta = useMemo(() => getBackgroundMeta(me), [me]);
  const mySubjects = useMemo(() => sanitizeSubjectList(studyData.subjects), [studyData.subjects]);

  // Dropdowns & pickers strictly reflect ONLY the active user's own subjects!
  const selectSubjectOptions = useMemo(() => {
    const combined = sanitizeSubjectList([
      ...mySubjects,
      ...(mySubjects.length === 0 ? myBgMeta.suggestions : []),
      'General'
    ]);
    return combined.map((s) => ({ id: s, label: s }));
  }, [mySubjects, myBgMeta.suggestions]);

  const quizSubjectPool = useMemo(() => {
    if (mySubjects.length > 0) return mySubjects;
    return myBgMeta.suggestions.slice(0, 6);
  }, [mySubjects, myBgMeta.suggestions]);

  // Keep active subject defaults synced with active user's configured subjects
  useEffect(() => {
    const first = mySubjects[0] || myBgMeta.suggestions[0] || 'General';
    if (!quizSubject || !quizSubjectPool.includes(quizSubject)) {
      setQuizSubject(quizSubjectPool[0] || first);
    }
    if (!taskSubject || !selectSubjectOptions.some((o) => o.id === taskSubject)) {
      setTaskSubject(first);
    }
    if (!remSubject || !selectSubjectOptions.some((o) => o.id === remSubject)) {
      setRemSubject(first);
    }
    if (!logSubject || logSubject === 'General' || !selectSubjectOptions.some((o) => o.id === logSubject)) {
      setLogSubject(first);
    }
  }, [mySubjects, quizSubjectPool, myBgMeta.suggestions]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  }, []);

  const todayKey = getIstDateKey();
  const stats = useMemo(() => computeStudyStats(studyData, todayKey), [studyData, todayKey]);

  const updateStudyData = useCallback((updater) => {
    setStudyData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveStudyData(me, next);
      StudyRepo.saveByRole(me, next).catch(() => {});
      return next;
    });
  }, [me]);

  // Sync summarized study progress, subjects, scores & daily heatmap activity (queued offline via StudyRepo)
  useEffect(() => {
    const summaryPayload = {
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
      activeSubject: focusStatus.subject,
      studyingNow: Boolean(focusStatus.running),
      subjects: mySubjects,
      dailyActivity: stats.dailyActivity
    };
    if (isOnline) {
      savePartnerStudyProgress(me, summaryPayload).catch(() => {
        StudyRepo.queueProgressSync(me, summaryPayload).catch(() => {});
      });
    } else {
      StudyRepo.queueProgressSync(me, summaryPayload).catch(() => {});
    }
  }, [
    me,
    isOnline,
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
    focusStatus.running,
    focusStatus.subject
  ]);

  const myRecommendations = useMemo(
    () => getRecommendedQuizzesForPerson(me, mySubjects),
    [me, mySubjects]
  );

  const handleAddSubject = (rawName) => {
    const clean = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 36);
    if (!clean) return;
    haptic?.(8);
    const nextMine = sanitizeSubjectList([...mySubjects, clean]);
    updateStudyData((prev) => ({ ...prev, subjects: nextMine }));
    setNewSubjectInput('');
    setQuizSubject(clean);
    showToast(`Added "${clean}" 📚`);
  };

  const handleRemoveSubject = (subjectName) => {
    haptic?.(6);
    const nextMine = mySubjects.filter((s) => s !== subjectName);
    updateStudyData((prev) => ({ ...prev, subjects: nextMine }));
  };

  const logLearningEntry = useCallback((subject, minutes, note = '', kind = 'focus') => {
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
  }, [updateStudyData]);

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
    const chosenSubject = quizSubject || mySubjects[0] || myBgMeta.suggestions[0] || 'General';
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

  const showSection = (name) => navigation.section === name;
  const navigateStudy = (section, target) => setNavigation({ section, target });

  const sectionSwipe = useSectionSwipe((direction) => {
    const index = STUDY_SECTIONS.findIndex(({ id }) => id === navigation.section);
    const next = STUDY_SECTIONS[index + direction];
    if (next) {
      haptic?.(5);
      navigateStudy(next.id);
    }
  });

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const target = navigation.target && workspace.querySelector(`#${navigation.target}`);
    if (!target) {
      workspace.parentElement?.scrollTo(0, 0);
      return;
    }
    if (navigation.target === 'study-tasks') target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }, [navigation]);

  return (
    <section className="study-experience relative z-10 flex h-full min-w-0 w-full flex-col text-[var(--text-primary)]">
      <header className="study-topbar">
        <div className="study-topbar-inner">
          <h1 className="study-topbar-title">Study</h1>
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              onOpenSettings?.();
            }}
            aria-label="Open profile and settings"
            className="study-profile-button"
          >
            <AvatarChip src={myProfile.avatarUrl} name={myName} size="size-9" isPartner={me === 'anvesha'} />
          </button>
        </div>

        <nav className="study-section-nav" aria-label="Study sections" data-no-tab-swipe {...sectionSwipe}>
          {STUDY_SECTIONS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={showSection(id)}
              onClick={() => {
                haptic?.(5);
                navigateStudy(id);
              }}
            >
              <StudyIcon name={icon} className="study-nav-icon" active={showSection(id)} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            {...M3_TOAST_MOTION}
            role="status"
            className="pointer-events-none fixed left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
            style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] text-[var(--accent-ink)]">
              ✓
            </span>
            <span className="truncate">{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Content */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 300))}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+106px)] md:px-6 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="study-workspace" ref={workspaceRef}>
          {showSection('dashboard') && (
            <StudyDashboard
              stats={stats}
              focusStatus={focusStatus}
              nextTask={studyData.tasks?.find((task) => !task.done)}
              onOpenFocus={() => {
                haptic?.(5);
                navigateStudy('focus');
              }}
              onOpenTasks={() => {
                haptic?.(5);
                setTaskFilter('pending');
                navigateStudy('focus', 'study-tasks');
              }}
            />
          )}
          <div hidden={!showSection('focus')} data-notification-anchor="study">
            <FocusTimerCard
              defaultSubject={mySubjects[0] || myBgMeta.suggestions[0] || 'DSA'}
              selectSubjectOptions={selectSubjectOptions}
              partnerName={partnerName}
              partnerStudy={partnerStudy}
              todayMinutes={stats.todayMinutes}
              streakDays={stats.streakDays}
              haptic={haptic}
              onLogLearningEntry={logLearningEntry}
              onShowToast={showToast}
              onFocusStatusChange={setFocusStatus}
            />
          </div>

          {/* 4. Study Tasks */}
          {showSection('focus') && (
            <motion.div {...m3CardProps(3)} className="study-card study-panel relative overflow-hidden">
              <CardArtwork src="/us-cards/bucket.webp" opacity={0.07} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <StudyIcon name="tasks" className="h-10 w-10 shrink-0" active />
                    <div>
                      <h2 id="study-tasks" tabIndex={-1} className="m-0 text-[15px] font-semibold">Tasks</h2>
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
                      No tasks in this view.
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

          {showSection('focus') && (
            <StudyDisclosure title="Study music" icon="music" onOpen={() => setMusicOpened(true)}>
              {musicOpened && <StudyMusicPlayer
                tracks={studyData.tracks}
                isOnline={isOnline}
                haptic={haptic}
                onAddTrack={(track) => {
                  updateStudyData((prev) => ({ ...prev, tracks: [...(prev.tracks || []), track] }));
                  showToast(`Added "${track.title}"`);
                }}
                onDeleteTrack={(id) => {
                  updateStudyData((prev) => ({
                    ...prev,
                    tracks: (prev.tracks || []).filter((track) => track.id !== id)
                  }));
                }}
              />}
            </StudyDisclosure>
          )}

          {/* 5. Study Reminders */}
          {showSection('focus') && (
            <StudyDisclosure title="Reminders" icon="reminder" notificationAnchor="study-reminder">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      haptic?.(10);
                      await sendCouplePing(me, `Study check-in time 📚 Let's focus together!`, { target: 'study' }).catch(() => {});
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
                        data-notification-id={rem.id}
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
                      No reminders scheduled.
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
            </StudyDisclosure>
          )}

          {showSection('focus') && (
            <StudyDisclosure title="Subjects" icon="subjects" detail={mySubjects.length ? String(mySubjects.length) : undefined}>
              <div className="study-subjects-list">
                {mySubjects.map((subject) => (
                  <button key={subject} type="button" aria-label={`Remove ${subject}`}
                    onClick={() => handleRemoveSubject(subject)}>
                    {subject}<X size={14} weight="bold" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <form onSubmit={(event) => {
                event.preventDefault();
                handleAddSubject(newSubjectInput);
              }} className="study-add-row">
                <input type="text" value={newSubjectInput} onChange={(event) => setNewSubjectInput(event.target.value)}
                  aria-label="New study subject" placeholder="Add a subject" maxLength={36}
                  className="app-input h-11 min-w-0 px-3 text-base select-text" />
                <button type="submit" className="study-primary" disabled={!newSubjectInput.trim()}>Add</button>
              </form>
              <div className="study-subjects-list">
                {myBgMeta.suggestions.filter((subject) => !mySubjects.some((saved) => saved.toLowerCase() === subject.toLowerCase()))
                  .slice(0, 8).map((subject) => (
                    <button key={subject} type="button" onClick={() => handleAddSubject(subject)}>
                      <Plus size={14} weight="bold" aria-hidden="true" />{subject}
                    </button>
                  ))}
              </div>
            </StudyDisclosure>
          )}

          {/* 3. Quick Quiz (Strictly active user's background & subjects) */}
          {showSection('practice') && (
            <motion.div {...m3CardProps(1)} className="study-card study-panel relative overflow-hidden">
              <CardArtwork src="/us-cards/question.webp" opacity={0.07} />
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <StudyIcon name="quiz" className="h-10 w-10 shrink-0" active={quizLoading || Boolean(activeQuiz)} />
                    <div>
                      <h2 className="m-0 text-[15px] font-semibold">Quick Quiz</h2>
                    </div>
                  </div>
                  <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                    Avg {stats.avgQuizPct}%
                  </span>
                </div>

                {!activeQuiz ? (
                  <div className="study-quiz-setup">
                    <div className="study-fields">
                      <div className="study-field">
                        <span>Subject</span>
                        <InAppSelect
                          value={quizSubject}
                          options={[...new Set([quizSubject, ...quizSubjectPool].filter(Boolean))].map((subject) => ({ id: subject, label: subject }))}
                          onChange={setQuizSubject}
                          title="Quiz subject"
                          onHaptic={haptic}
                          className="h-11 px-3 text-[12.5px]"
                        />
                      </div>
                      <label className="study-field">
                        <span>Chapter</span>
                        <input
                          type="text"
                          value={customQuizTopic}
                          onChange={(event) => setCustomQuizTopic(event.target.value)}
                          placeholder="Optional"
                          className="app-input h-11 min-w-0 px-3 text-base select-text"
                        />
                      </label>
                      <div className="study-field">
                        <span>Difficulty</span>
                        <InAppSelect value={quizDifficulty} options={QUIZ_DIFFICULTIES} onChange={setQuizDifficulty}
                          title="Quiz difficulty" onHaptic={haptic} className="h-11 px-3 text-[12.5px]" />
                      </div>
                      <div className="study-field">
                        <span>Length</span>
                        <InAppSelect value={quizCount} options={QUIZ_COUNTS} onChange={setQuizCount}
                          title="Number of questions" onHaptic={haptic} className="h-11 px-3 text-[12.5px]" />
                      </div>
                    </div>
                    <button type="button" disabled={quizLoading} onClick={handleStartQuiz} className="study-primary">
                      <Sparkle size={16} weight="fill" className={quizLoading ? 'animate-spin' : undefined} aria-hidden="true" />
                      {quizLoading ? 'Preparing quiz…' : 'Start quiz'}
                    </button>
                    {myRecommendations.length > 0 && (
                      <StudyDisclosure title="Suggested topics" icon="quiz">
                        <div className="study-suggestions">
                          {myRecommendations.map((rec) => (
                            <button
                              key={`${rec.subject}-${rec.topic}`}
                              type="button"
                              onClick={() => {
                                haptic?.(6);
                                setQuizSubject(rec.subject);
                                setCustomQuizTopic(rec.topic);
                                setQuizDifficulty(rec.difficulty || 'medium');
                              }}
                            >
                              <strong>{rec.subject}</strong>
                              <small>{rec.topic}</small>
                            </button>
                          ))}
                        </div>
                      </StudyDisclosure>
                    )}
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
                    <div className="study-quiz-options space-y-1.5" role="group" aria-label="Quiz answers">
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

          {/* 0a. Partner Scoreboard, Scores Comparison & Shared Tests */}
          {showSection('practice') && (
            <PartnerQuizHub
              id="study-shared-tests"
              notificationFocus={studyNotice?.target === 'study-tests' ? studyNotice : null}
              me={me}
              myName={myName}
              partnerName={partnerName}
              myAvatar={myProfile.avatarUrl}
              partnerAvatar={partnerProfile.avatarUrl}
              myStats={stats}
              myQuizzes={studyData.quizResults || []}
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
          )}

          {/* 0b. LeetCode-Style Green Study Streak Heatmap */}
          {showSection('dashboard') && (
            <StudyHeatmap
              id="study-activity"
              myName={myName}
              partnerName={partnerName}
              myDailyActivity={stats.dailyActivity}
              partnerDailyActivity={partnerStudy?.dailyActivity || null}
              haptic={haptic}
            />
          )}

          {/* 6. Learning Progress Tracker */}
          {showSection('dashboard') && (
            <StudyDisclosure title="Learning log" icon="journal">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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
                      No study sessions logged yet.
                    </p>
                  )}
                </div>
            </StudyDisclosure>
          )}
          <button type="button" className="study-guide-button" onClick={() => setTourOpen(true)}>
            <StudyIcon name="subjects" className="size-6 shrink-0" /> Study guide
          </button>
        </div>
      </PullToRefresh>

      {/* Optional guided feature tour */}
      <StudyWalkthroughModal
        open={tourOpen}
        myName={myName}
        partnerName={partnerName}
        streamLabel={myBgMeta.label}
        onNavigateSection={navigateStudy}
        onComplete={() => setTourOpen(false)}
        haptic={haptic}
      />
    </section>
  );
});

export default StudyTabView;
