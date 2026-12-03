import { memo, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowClockwise, CheckCircle, Pause, Play } from '@phosphor-icons/react';
import { StudyTimer3D } from '../Icons3D.jsx';
import { CardArtwork } from '../ui/CardArtwork.jsx';
import { InAppSelect } from '../ui/InAppSelect.jsx';
import { m3CardProps } from '../../utils/androidMotion.js';
import { launchConfetti } from '../../utils/confetti.js';
import { showInstantNotification } from '../../utils/notifications.js';
import { loadActiveStudyTimer, saveActiveStudyTimer } from '../../utils/studyStorage.js';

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

function formatTimerClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Self-contained Focus Timer card so 1s interval ticks never re-render parent StudyTabView.
 */
export const FocusTimerCard = memo(function FocusTimerCard({
  defaultSubject = 'DSA',
  selectSubjectOptions = [],
  partnerName = 'Partner',
  partnerStudy = null,
  haptic,
  onLogLearningEntry,
  onShowToast,
  onFocusStatusChange
}) {
  const [timerState, setTimerState] = useState(() => {
    const saved = loadActiveStudyTimer();
    if (saved && typeof saved === 'object') return saved;
    return {
      mode: 'countdown',
      targetMins: 25,
      remainingSec: 25 * 60,
      elapsedSec: 0,
      running: false,
      lastTickAt: 0,
      subject: defaultSubject
    };
  });

  const callbacksRef = useRef({ onLogLearningEntry, onShowToast });
  callbacksRef.current = { onLogLearningEntry, onShowToast };

  // Keep selected timer topic synced with user's configured subject pool
  useEffect(() => {
    if (
      selectSubjectOptions.length > 0 &&
      (!timerState.subject || !selectSubjectOptions.some((o) => o.id === timerState.subject))
    ) {
      setTimerState((p) => ({ ...p, subject: defaultSubject || selectSubjectOptions[0].id }));
    }
  }, [defaultSubject, selectSubjectOptions, timerState.subject]);

  // Notify parent only when running state or topic changes (never on 1s ticks)
  useEffect(() => {
    onFocusStatusChange?.({
      running: Boolean(timerState.running),
      subject: timerState.subject
    });
  }, [onFocusStatusChange, timerState.running, timerState.subject]);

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
          const minsLogged = Math.max(1, Math.round(nextElapsed / 60) || prev.targetMins);
          const finishedSubject = prev.subject || 'Focus Session';
          queueMicrotask(() => {
            callbacksRef.current.onLogLearningEntry?.(
              finishedSubject,
              minsLogged,
              `Completed ${minsLogged}m focus timer`
            );
            launchConfetti({ particleCount: 36, spread: 60, origin: { y: 0.45 } });
            showInstantNotification('Study session complete! 🎉', `Logged ${minsLogged}m of ${finishedSubject}`);
            callbacksRef.current.onShowToast?.(`+${minsLogged}m logged in Learning Tracker 🎉`);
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
    callbacksRef.current.onLogLearningEntry?.(
      timerState.subject,
      minsLogged,
      `Focused ${minsLogged}m on ${timerState.subject}`
    );
    callbacksRef.current.onShowToast?.(`Saved ${minsLogged}m to Learning Tracker ✓`);
    setTimerState((prev) => ({
      ...prev,
      running: false,
      remainingSec: prev.mode === 'countdown' ? prev.targetMins * 60 : 0,
      elapsedSec: 0,
      lastTickAt: 0
    }));
  };

  return (
    <motion.div {...m3CardProps(1)} className="app-card-strong relative overflow-hidden p-4.5 md:col-span-2">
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
  );
});
