import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, X } from '@phosphor-icons/react';
import {
  StudyCap3D,
  StudyFlame3D,
  StudyQuizBrain3D,
  StudyTimer3D,
  StudyTrophy3D
} from './Icons3D.jsx';

/**
 * Interactive one-time step-by-step guided walkthrough shown once per major release.
 * Switches the active Study section behind the modal as the user steps through features.
 */
export default function StudyWalkthroughModal({
  open,
  myName = 'Me',
  partnerName = 'Partner',
  streamLabel = 'Study',
  onNavigateSection,
  onComplete,
  haptic
}) {
  const [stepIndex, setStepIndex] = useState(0);

  const steps = [
    {
      section: 'focus',
      Icon: StudyCap3D,
      badge: `Step 1 · Your ${streamLabel} Subjects`,
      title: `${myName}'s Personal Workspace`,
      body: `Only your ${streamLabel} subjects appear here — clean and distraction-free. Manage them anytime in the top strip to tailor your timer, tasks, and quizzes.`
    },
    {
      section: 'focus',
      Icon: StudyTimer3D,
      badge: 'Step 2 · Focus Time & Audio Music',
      title: 'Stay in Flow With Study Music',
      body: 'Use Focus Timer or Stopwatch while listening to audio-only YouTube study music (zero video distraction). Every completed session saves automatically.'
    },
    {
      section: 'quiz',
      Icon: StudyQuizBrain3D,
      badge: 'Step 3 · Groq AI Quiz + Recommendations',
      title: 'Practice at Your Level',
      body: `Pick from your ${streamLabel} recommendations or any of your subjects, set Easy / Medium / Hard difficulty, and generate fresh Groq MCQs instantly.`
    },
    {
      section: 'streak',
      Icon: StudyFlame3D,
      badge: 'Step 4 · Green Streak Chart',
      title: 'LeetCode-Style Consistency',
      body: 'Every focus session, completed task, and quiz lights up your daily green grid and pushes your current & max streak higher.'
    },
    {
      section: 'partner',
      Icon: StudyTrophy3D,
      badge: `Step 5 · Check Scores & Test ${partnerName}`,
      title: 'Challenge Each Other',
      body: `Check ${partnerName}'s latest scores anytime, or build a custom or AI-assisted quiz to send to ${partnerName} without mixing your subject lists.`
    }
  ];

  useEffect(() => {
    if (open) {
      setStepIndex(0);
      onNavigateSection?.(steps[0].section);
    }
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const current = steps[stepIndex] || steps[0];
  const StepIcon = current.Icon;
  const isLast = stepIndex === steps.length - 1;

  const goTo = (nextIdx) => {
    haptic?.(6);
    setStepIndex(nextIdx);
    const targetSection = steps[nextIdx]?.section;
    if (targetSection) onNavigateSection?.(targetSection);
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4"
        role="dialog"
        aria-modal="true"
        aria-label={current.title}
      >
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className="app-card-strong max-h-[85dvh] w-full max-w-md overflow-y-auto border border-[var(--border-strong)] p-5 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-[var(--accent-tint)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
              {current.badge}
            </span>
            <button
              type="button"
              onClick={() => {
                haptic?.(5);
                onComplete?.();
              }}
              aria-label="Close walkthrough"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-4 flex items-start gap-3.5">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-tint)] shadow-inner">
              <StepIcon className="h-9 w-9" active />
            </span>
            <div>
              <h3 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                {current.title}
              </h3>
              <p className="m-0 mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
                {current.body}
              </p>
            </div>
          </div>

          {/* Step Dots */}
          <div className="mb-4 flex items-center justify-center gap-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.badge}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex ? 'w-6 bg-[var(--accent)]' : 'w-2 bg-[var(--border-strong)]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => goTo(stepIndex - 1)}
                className="inline-flex h-10 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-4 text-[12.5px] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  haptic?.(4);
                  onComplete?.();
                }}
                className="inline-flex h-10 items-center rounded-full px-3 text-[12px] font-medium text-[var(--text-muted)] cursor-pointer"
              >
                Skip tour
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={() => {
                  haptic?.(10);
                  onComplete?.();
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-sm cursor-pointer active:scale-95"
              >
                <Check className="h-4 w-4" weight="bold" />
                <span>Start Studying</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goTo(stepIndex + 1)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-sm cursor-pointer active:scale-95"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" weight="bold" />
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
