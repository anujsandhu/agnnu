import { useMemo, useState } from 'react';
import {
  Check,
  PaperPlaneTilt,
  Plus,
  Sparkle,
  Trash
} from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import { StudyTrophy3D } from './Icons3D.jsx';
import { InAppSelect } from './ui/InAppSelect.jsx';
import { generateStudyQuickQuiz } from '../services/groq.js';
import {
  createStudyChallenge,
  deleteStudyChallenge,
  sendCouplePing,
  submitStudyChallengeResult
} from '../services/firestore.js';
import { launchConfetti } from '../utils/confetti.js';
import { getIstDateKey } from '../utils/istTime.js';
import { getBackgroundMeta, sanitizeSubjectList } from '../utils/studyStorage.js';

/**
 * Shows live couple scoreboard (B.Tech vs Commerce), recent quiz scores for both partners,
 * and allows creating custom or Groq-assisted tests to send to your partner and take theirs.
 */
export default function PartnerQuizHub({
  me,
  myName,
  partnerName,
  myAvatar,
  partnerAvatar,
  myStats,
  myQuizzes = [],
  mySubjects = [],
  partnerStudy = null,
  challenges = [],
  onCompleteChallengeLocal,
  onToast,
  haptic
}) {
  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myBg = useMemo(() => getBackgroundMeta(me), [me]);
  const partnerBg = useMemo(() => getBackgroundMeta(partnerKey), [partnerKey]);
  const partnerSubjects = useMemo(
    () => sanitizeSubjectList(partnerStudy?.subjects?.length ? partnerStudy.subjects : partnerBg.suggestions),
    [partnerStudy?.subjects, partnerBg.suggestions]
  );

  const [activeMode, setActiveMode] = useState('scores'); // 'scores' | 'tests' | 'create'
  const [scoreOwner, setScoreOwner] = useState('partner'); // 'partner' | 'me'

  // Custom / Shared Test Builder State
  const [testSubject, setTestSubject] = useState(() => partnerSubjects[0] || partnerBg.suggestions[0]);
  const [testTitle, setTestTitle] = useState('');
  const [testDifficulty, setTestDifficulty] = useState('medium');
  const [draftQuestions, setDraftQuestions] = useState([]);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  // Manual single question composer
  const [qPrompt, setQPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState(0);
  const [qNote, setQNote] = useState('');

  // Active Partner Test Runner State
  const [takingChallenge, setTakingChallenge] = useState(null);
  const [runIdx, setRunIdx] = useState(0);
  const [runSelected, setRunSelected] = useState(null);
  const [runScore, setRunScore] = useState(0);
  const [runDone, setRunDone] = useState(false);

  const visibleChallenges = useMemo(
    () => (Array.isArray(challenges) ? challenges.filter((c) => !c?.deletedAt) : []),
    [challenges]
  );
  const inboxChallenges = useMemo(
    () => visibleChallenges.filter((c) => c.from !== me),
    [visibleChallenges, me]
  );

  const partnerQuizzes = Array.isArray(partnerStudy?.recentQuizzes) ? partnerStudy.recentQuizzes : [];

  const handleAddManualQuestion = () => {
    const cleanQ = qPrompt.trim();
    const opts = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
    if (!cleanQ || opts.some((o) => !o)) {
      onToast?.('Enter question + all 4 options first');
      return;
    }
    haptic?.(8);
    setDraftQuestions((prev) => [
      ...prev,
      {
        id: `mq-${Date.now()}-${prev.length}`,
        question: cleanQ,
        options: opts,
        correctIndex: correctIdx,
        explanation: qNote.trim()
      }
    ]);
    setQPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIdx(0);
    setQNote('');
  };

  const handleAiDraftForPartner = async () => {
    if (aiDrafting) return;
    haptic?.(10);
    setAiDrafting(true);
    try {
      const subj = testSubject || partnerSubjects[0] || 'General';
      const generated = await generateStudyQuickQuiz({
        subject: subj,
        topic: testTitle.trim() || subj,
        difficulty: testDifficulty,
        count: 5
      });
      if (generated?.questions?.length) {
        setDraftQuestions((prev) => [...prev, ...generated.questions].slice(0, 12));
        onToast?.(`Drafted ${generated.questions.length} ${testDifficulty} Qs for ${partnerName} ✨`);
      }
    } finally {
      setAiDrafting(false);
    }
  };

  const handleSendChallenge = async () => {
    if (draftQuestions.length === 0 || sendingTest) return;
    haptic?.(12);
    setSendingTest(true);
    try {
      const subj = testSubject || partnerSubjects[0] || 'General';
      const cleanTitle = testTitle.trim() || `${subj} · ${testDifficulty.toUpperCase()} Challenge`;
      const created = await createStudyChallenge({
        from: me,
        fromName: myName,
        to: partnerKey,
        subject: subj,
        title: cleanTitle,
        difficulty: testDifficulty,
        questions: draftQuestions
      });
      if (created) {
        await sendCouplePing(me, `Sent you a ${draftQuestions.length}Q ${subj} (${testDifficulty}) test! Take it in Study tab 📝`).catch(() => {});
        setDraftQuestions([]);
        setTestTitle('');
        setActiveMode('tests');
        onToast?.(`Test sent to ${partnerName} 🚀`);
      }
    } finally {
      setSendingTest(false);
    }
  };

  const startPartnerTest = (chal) => {
    haptic?.(10);
    setTakingChallenge(chal);
    setRunIdx(0);
    setRunSelected(null);
    setRunScore(0);
    setRunDone(false);
  };

  const handleAnswerPartnerTest = (optIdx) => {
    if (runSelected !== null || !takingChallenge) return;
    const curQ = takingChallenge.questions[runIdx];
    const ok = optIdx === curQ.correctIndex;
    haptic?.(ok ? 12 : 6);
    setRunSelected(optIdx);
    if (ok) setRunScore((s) => s + 1);
  };

  const handleNextPartnerQuestion = async () => {
    if (!takingChallenge) return;
    haptic?.(6);
    if (runIdx + 1 >= takingChallenge.questions.length) {
      const total = takingChallenge.questions.length;
      const pct = Math.round((runScore / Math.max(1, total)) * 100);
      setRunDone(true);
      await submitStudyChallengeResult(takingChallenge.id, me, {
        score: runScore,
        total,
        pct,
        dateKey: getIstDateKey()
      }).catch(() => {});
      onCompleteChallengeLocal?.({
        challenge: takingChallenge,
        score: runScore,
        total,
        pct
      });
      if (pct >= 80) launchConfetti({ particleCount: 32, spread: 55, origin: { y: 0.45 } });
      await sendCouplePing(me, `Finished your "${takingChallenge.title}" test: ${runScore}/${total} (${pct}%) 🏆`).catch(() => {});
      onToast?.(`Submitted score: ${runScore}/${total} (${pct}%) 🏆`);
    } else {
      setRunIdx((i) => i + 1);
      setRunSelected(null);
    }
  };

  return (
    <div className="app-card relative overflow-hidden p-4.5 md:col-span-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)]">
            <StudyTrophy3D className="h-7 w-7" active />
          </span>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Scores &amp; Shared Tests
            </div>
            <h2 className="m-0 text-[15px] font-semibold">
              Check Scores &amp; Test {partnerName}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
          {[
            { id: 'scores', label: 'Scores' },
            { id: 'tests', label: `Tests (${inboxChallenges.length})` },
            { id: 'create', label: '+ Make Test' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                haptic?.(5);
                setTakingChallenge(null);
                setActiveMode(tab.id);
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                activeMode === tab.id
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode 1: Couple Scoreboard & Recent Quiz Scores */}
      {activeMode === 'scores' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* My Score Summary */}
            <div className="app-well p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AvatarChip src={myAvatar} name={myName} size="h-7 w-7" textSize="text-[10px]" isPartner={me === 'anvesha'} />
                  <div>
                    <div className="text-[13px] font-semibold">{myName}</div>
                    <div className="text-[10.5px] text-[var(--accent)] font-medium">{myBg.label}</div>
                  </div>
                </div>
                <span className="font-mono-num rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  Avg {myStats.avgQuizPct}%
                </span>
              </div>
              <div className="font-mono-num grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{myStats.todayMinutes}m</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Today</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{myStats.streakDays}d</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Streak</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{myStats.quizzesTaken}</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Quizzes</div>
                </div>
              </div>
            </div>

            {/* Partner Score Summary */}
            <div className="app-well p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AvatarChip src={partnerAvatar} name={partnerName} size="h-7 w-7" textSize="text-[10px]" isPartner={partnerKey === 'anvesha'} />
                  <div>
                    <div className="text-[13px] font-semibold">{partnerName}</div>
                    <div className="text-[10.5px] text-[var(--accent)] font-medium">{partnerBg.label}</div>
                  </div>
                </div>
                <span className="font-mono-num rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  Avg {partnerStudy?.avgQuizPct || 0}%
                </span>
              </div>
              <div className="font-mono-num grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{partnerStudy?.todayMinutes || 0}m</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Today</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{partnerStudy?.streakDays || 0}d</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Streak</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-card)] py-1.5">
                  <div className="font-semibold text-[var(--text-primary)]">{partnerStudy?.quizzesTaken ?? partnerQuizzes.length}</div>
                  <div className="text-[9.5px] text-[var(--text-muted)]">Quizzes</div>
                </div>
              </div>
            </div>
          </div>

          {/* Toggle Recent Quiz Scores Feed */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-[var(--text-muted)]">
              Recent quiz scorecard
            </span>
            <div className="flex gap-1">
              {[
                { id: 'partner', label: `${partnerName}'s Scores` },
                { id: 'me', label: `${myName}'s Scores` }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScoreOwner(s.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                    scoreOwner === s.id
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
            {((scoreOwner === 'partner' ? partnerQuizzes : myQuizzes) || []).length > 0 ? (
              (scoreOwner === 'partner' ? partnerQuizzes : myQuizzes).slice(0, 10).map((q) => (
                <div
                  key={q.id || `${q.topic}-${q.at}`}
                  className="app-well flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--text-primary)]">
                      {q.topic || q.subject}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] uppercase">
                      {q.difficulty || 'medium'} · {q.dateKey || 'Today'}
                    </div>
                  </div>
                  <span className="font-mono-num shrink-0 rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--accent)]">
                    {q.score}/{q.total} ({q.pct}%)
                  </span>
                </div>
              ))
            ) : (
              <p className="m-0 py-2.5 text-center text-[12px] text-[var(--text-muted)]">
                No quiz scores recorded for {scoreOwner === 'partner' ? partnerName : myName} yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Shared Tests List & Interactive Runner */}
      {activeMode === 'tests' && (
        takingChallenge ? (
          runDone ? (
            <div className="app-well space-y-3 p-4 text-center">
              <div className="text-[28px] font-semibold text-[var(--accent)]">
                {runScore} / {takingChallenge.questions.length}
              </div>
              <p className="m-0 text-[12.5px] text-[var(--text-muted)]">
                {takingChallenge.title} · Score sent back to {takingChallenge.fromName}!
              </p>
              <button
                type="button"
                onClick={() => setTakingChallenge(null)}
                className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer"
              >
                Back to Shared Tests
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11.5px] font-semibold text-[var(--text-muted)]">
                <span>{takingChallenge.title} · Q{runIdx + 1}/{takingChallenge.questions.length}</span>
                <span>Score: {runScore}</span>
              </div>
              <div className="app-well p-3.5 text-[13.5px] font-medium text-[var(--text-primary)]">
                {takingChallenge.questions[runIdx].question}
              </div>
              <div className="space-y-1.5">
                {takingChallenge.questions[runIdx].options.map((opt, idx) => {
                  const picked = runSelected === idx;
                  const correct = idx === takingChallenge.questions[runIdx].correctIndex;
                  const revealed = runSelected !== null;
                  let cls = 'border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]';
                  if (revealed && correct) cls = 'border-emerald-500/60 bg-emerald-500/15 text-[var(--status-success)] font-semibold';
                  else if (revealed && picked && !correct) cls = 'border-rose-500/60 bg-rose-500/15 text-[var(--status-danger)]';
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleAnswerPartnerTest(idx)}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] cursor-pointer ${cls}`}
                    >
                      <span>{opt}</span>
                      {revealed && correct && <Check className="h-4 w-4 shrink-0" weight="bold" />}
                    </button>
                  );
                })}
              </div>
              {runSelected !== null && (
                <div className="space-y-2">
                  {takingChallenge.questions[runIdx].explanation && (
                    <p className="m-0 rounded-xl bg-[var(--surface-well)] px-3 py-2 text-[11.5px] text-[var(--text-muted)]">
                      💡 {takingChallenge.questions[runIdx].explanation}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleNextPartnerQuestion}
                    className="h-10 w-full rounded-2xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] cursor-pointer"
                  >
                    {runIdx + 1 >= takingChallenge.questions.length ? 'Finish & Submit Score' : 'Next Question →'}
                  </button>
                </div>
              )}
            </div>
          )
        ) : (
          <div className="space-y-2">
            {visibleChallenges.length > 0 ? (
              visibleChallenges.map((c) => {
                const isFromPartner = c.from !== me;
                const receiverAttempt = c.attempts?.[isFromPartner ? me : partnerKey];
                return (
                  <div
                    key={c.id}
                    className="app-well flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[var(--text-primary)]">{c.title}</span>
                        <span className="rounded-full bg-[var(--accent-tint)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent)]">
                          {c.difficulty}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {isFromPartner ? `From ${c.fromName}` : `Sent to ${partnerName}`} · {c.questions.length} Qs · {c.subject}
                        {receiverAttempt ? ` · Score: ${receiverAttempt.score}/${receiverAttempt.total} (${receiverAttempt.pct}%)` : ' · Waiting'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startPartnerTest(c)}
                        className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--accent-ink)] cursor-pointer active:scale-95"
                      >
                        {isFromPartner ? (receiverAttempt ? 'Retake' : 'Take Test') : 'Preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStudyChallenge(c.id)}
                        aria-label="Delete shared test"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="app-well p-4 text-center text-[12px] text-[var(--text-muted)]">
                No shared tests yet. Tap &ldquo;+ Make Test&rdquo; to create questions for {partnerName}!
              </div>
            )}
          </div>
        )
      )}

      {/* Mode 3: Make a Custom / Groq Test & Send to Partner */}
      {activeMode === 'create' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <InAppSelect
              value={testSubject}
              options={partnerSubjects.map((s) => ({ id: s, label: `${s} (${partnerBg.label})` }))}
              onChange={setTestSubject}
              title={`Choose ${partnerName}'s subject`}
              onHaptic={haptic}
              className="h-9.5 px-3 text-[12px]"
            />
            <input
              type="text"
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder={`Test title for ${partnerName}…`}
              className="app-input h-9.5 px-3 text-[12px] focus:outline-none select-text"
            />
            <div className="flex items-center justify-between gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
              {['easy', 'medium', 'hard'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTestDifficulty(d)}
                  className={`flex-1 rounded-full py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    testDifficulty === d
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Quick AI Draft + Add Manual Question */}
          <div className="app-well space-y-2.5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                Write your own question for {partnerName}
              </span>
              <button
                type="button"
                disabled={aiDrafting}
                onClick={handleAiDraftForPartner}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-tint)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer disabled:opacity-50"
              >
                <Sparkle className={`h-3.5 w-3.5 ${aiDrafting ? 'animate-spin' : ''}`} weight="fill" />
                <span>{aiDrafting ? 'Drafting…' : `AI Draft 5 ${partnerBg.label} Qs`}</span>
              </button>
            </div>

            <input
              type="text"
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Question text…"
              className="app-input h-9.5 w-full px-3 text-[12.5px] focus:outline-none select-text"
            />

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {[
                { idx: 0, label: 'A', val: optA, set: setOptA },
                { idx: 1, label: 'B', val: optB, set: setOptB },
                { idx: 2, label: 'C', val: optC, set: setOptC },
                { idx: 3, label: 'D', val: optD, set: setOptD }
              ].map((o) => (
                <div key={o.label} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCorrectIdx(o.idx)}
                    title="Mark as correct option"
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11.5px] font-bold cursor-pointer ${
                      correctIdx === o.idx
                        ? 'bg-emerald-600 text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)]'
                    }`}
                  >
                    {o.label}
                  </button>
                  <input
                    type="text"
                    value={o.val}
                    onChange={(e) => o.set(e.target.value)}
                    placeholder={`Option ${o.label}${correctIdx === o.idx ? ' (Correct ✓)' : ''}`}
                    className="app-input h-8.5 min-w-0 flex-1 px-2.5 text-[12px] focus:outline-none select-text"
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={qNote}
                onChange={(e) => setQNote(e.target.value)}
                placeholder="Optional explanation shown after answer…"
                className="app-input h-9 min-w-0 flex-1 px-3 text-[12px] focus:outline-none select-text"
              />
              <button
                type="button"
                onClick={handleAddManualQuestion}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-2xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" weight="bold" />
                <span>Add Q</span>
              </button>
            </div>
          </div>

          {/* Draft Questions Preview & Send */}
          {draftQuestions.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11.5px] font-semibold">
                <span>Draft Test ({draftQuestions.length} questions ready)</span>
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={handleSendChallenge}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <PaperPlaneTilt className="h-3.5 w-3.5" weight="fill" />
                  <span>{sendingTest ? 'Sending…' : `Send Test to ${partnerName}`}</span>
                </button>
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                {draftQuestions.map((dq, i) => (
                  <div key={dq.id || i} className="app-well flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-[var(--accent)]">Q{i + 1}.</span> {dq.question}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftQuestions((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
