import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { CalendarBlank, CaretLeft, CaretRight, Check, X } from '@phosphor-icons/react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function parseIsoDate(iso) {
  if (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIsoDate(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatReadableDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'Pick date';
  const { year, month, day } = parseIsoDate(iso);
  return `${String(day).padStart(2, '0')} ${MONTHS[month]?.slice(0, 3) || ''} ${year}`;
}

/**
 * Custom editorial in-app date picker modal replacing OS <input type="date">
 * so Android WebView never stalls keyboard state or hides the bottom nav dock.
 */
export function InAppDatePicker({
  value = '',
  onChange,
  title = 'Choose special date',
  placeholder = 'Pick date',
  className = 'h-10 px-3 text-[12px]',
  onHaptic
}) {
  const [open, setOpen] = useState(false);
  const initial = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [draftIso, setDraftIso] = useState(value || '');

  useEffect(() => {
    if (!open) return undefined;
    const parsed = parseIsoDate(value);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setDraftIso(value || toIsoDate(parsed.year, parsed.month, parsed.day));

    const onBack = (e) => {
      e.preventDefault();
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('agnnu:back', onBack);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('agnnu:back', onBack);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, value]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    onHaptic?.(5);
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const handleConfirm = (iso = draftIso) => {
    onHaptic?.(8);
    if (iso) onChange?.(iso);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          onHaptic?.(6);
          setOpen(true);
        }}
        aria-label={title}
        className={`app-input inline-flex items-center justify-between gap-1.5 font-medium focus:outline-none cursor-pointer ${
          value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
        } ${className}`}
      >
        <CalendarBlank className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" weight="duotone" />
        <span className="truncate">{value ? formatReadableDate(value) : placeholder}</span>
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {open && (
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[135] flex items-end justify-center bg-black/60 md:items-center md:p-4"
              role="presentation"
            >
              <Motion.div
                initial={{ y: 40, opacity: 0.9 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 260 }}
                dragElastic={{ top: 0.04, bottom: 0.45 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 75 || info.velocity.y > 360) {
                    onHaptic?.(5);
                    setOpen(false);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="w-full max-w-md rounded-t-3xl border border-b-0 border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] text-[var(--text-primary)] shadow-[0_-18px_48px_rgba(0,0,0,0.45)] md:rounded-3xl md:border-b"
              >
                <div className="mx-auto mb-3 flex cursor-grab justify-center active:cursor-grabbing">
                  <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
                </div>

                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="m-0 text-[15px] font-semibold">{title}</h3>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatReadableDate(draftIso)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.(6);
                        const now = new Date();
                        setViewYear(now.getFullYear());
                        setViewMonth(now.getMonth());
                        setDraftIso(todayIso);
                      }}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Close"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-well)] text-[var(--text-muted)] cursor-pointer"
                    >
                      <X className="h-4 w-4" weight="bold" />
                    </button>
                  </div>
                </div>

                {/* Month & Year Navigation */}
                <div className="mb-3 flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Previous month"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-primary)] active:scale-95 cursor-pointer"
                  >
                    <CaretLeft className="h-4 w-4" weight="bold" />
                  </button>
                  <div className="flex items-center gap-2 text-[13.5px] font-semibold">
                    <span>{MONTHS[viewMonth]}</span>
                    <button
                      type="button"
                      onClick={() => setViewYear((y) => y + 1)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setViewYear((y) => y - 1);
                      }}
                      title="Tap to advance year"
                      className="font-mono-num rounded-lg bg-[var(--surface-card)] px-2 py-0.5 text-[12px] text-[var(--accent)] cursor-pointer"
                    >
                      {viewYear}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Next month"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-primary)] active:scale-95 cursor-pointer"
                  >
                    <CaretRight className="h-4 w-4" weight="bold" />
                  </button>
                </div>

                {/* Weekday Headers */}
                <div className="mb-1.5 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--text-muted)]">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="py-1">{w}</div>
                  ))}
                </div>

                {/* Calendar Day Grid */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((day, idx) => {
                    if (!day) return <div key={`empty-${idx}`} className="h-9" />;
                    const iso = toIsoDate(viewYear, viewMonth, day);
                    const selected = draftIso === iso;
                    const isToday = todayIso === iso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => {
                          onHaptic?.(5);
                          setDraftIso(iso);
                        }}
                        className={`font-mono-num flex h-9 items-center justify-center rounded-xl text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
                          selected
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold shadow-sm'
                            : isToday
                              ? 'border border-[var(--accent)]/60 bg-[var(--accent-tint)] text-[var(--accent)] font-semibold'
                              : 'text-[var(--text-primary)] hover:bg-[var(--surface-well)]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="app-well h-10 flex-1 text-[12.5px] font-medium text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirm(draftIso)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-[0.985] cursor-pointer"
                  >
                    <Check className="h-4 w-4" weight="bold" />
                    <span>Select date</span>
                  </button>
                </div>
              </Motion.div>
            </Motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}

export default InAppDatePicker;
