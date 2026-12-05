import { useMemo, useRef, useState } from 'react';
import { CalendarBlank, CaretLeft, CaretRight, Check } from '@phosphor-icons/react';
import { BottomSheet } from './BottomSheet';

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
  const triggerRef = useRef(null);
  const initial = parseIsoDate(value);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [draftIso, setDraftIso] = useState(value || '');
  const close = () => setOpen(false);

  const openCalendar = () => {
    const { year, month, day } = parseIsoDate(value);
    setViewYear(year);
    setViewMonth(month);
    setDraftIso(value || toIsoDate(year, month, day));
    onHaptic?.(6);
    setOpen(true);
  };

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

  const handleConfirm = () => {
    onHaptic?.(8);
    if (draftIso) onChange?.(draftIso);
    close();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openCalendar}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`app-input inline-flex items-center justify-between gap-1.5 font-medium focus:outline-none cursor-pointer ${
          value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
        } ${className}`}
      >
        <CalendarBlank className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" weight="duotone" />
        <span className="truncate">{value ? formatReadableDate(value) : placeholder}</span>
      </button>

      <BottomSheet
        open={open}
        title={title}
        description={formatReadableDate(draftIso)}
        layer={135}
        returnFocusRef={triggerRef}
        onClose={close}
        onDragClose={() => {
          onHaptic?.(5);
          close();
        }}
        footer={(
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={close}
              className="app-well min-h-11 text-[13px] font-medium text-[var(--text-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-[0.985] cursor-pointer"
            >
              <Check className="h-4 w-4" weight="bold" />
              Select date
            </button>
          </div>
        )}
      >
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
        <div className="grid grid-cols-7 gap-1" role="group" aria-label={`${MONTHS[viewMonth]} ${viewYear}`}>
          {calendarCells.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="h-9" />;
            const iso = toIsoDate(viewYear, viewMonth, day);
            const selected = draftIso === iso;
            const isToday = todayIso === iso;
            return (
              <button
                key={iso}
                type="button"
                aria-label={`${MONTHS[viewMonth]} ${day}, ${viewYear}`}
                aria-pressed={selected}
                aria-current={isToday ? 'date' : undefined}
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
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => {
              onHaptic?.(6);
              const now = parseIsoDate(todayIso);
              setViewYear(now.year);
              setViewMonth(now.month);
              setDraftIso(todayIso);
            }}
            className="min-h-10 rounded-xl px-3 text-[13px] font-semibold text-[var(--accent)] cursor-pointer"
          >
            Today
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

export default InAppDatePicker;
