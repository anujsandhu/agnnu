import React from 'react';

const TONE_MAP = {
  online: {
    dot: 'var(--status-success)',
    bg: 'rgba(90, 192, 142, 0.13)',
    text: 'var(--text-primary)'
  },
  offline: {
    dot: 'var(--status-warning)',
    bg: 'rgba(224, 168, 101, 0.14)',
    text: 'var(--text-primary)'
  },
  accent: {
    dot: 'var(--accent)',
    bg: 'var(--accent-tint)',
    text: 'var(--accent)'
  },
  muted: {
    dot: 'var(--text-subtle)',
    bg: 'var(--surface-well)',
    text: 'var(--text-muted)'
  }
};

/**
 * Minimal semantic status badge with live indicator dot.
 */
export function StatusBadge({
  tone = 'muted',
  pulse = false,
  icon = null,
  children,
  className = ''
}) {
  const palette = TONE_MAP[tone] || TONE_MAP.muted;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--border-subtle)] ${className}`.trim()}
      style={{ background: palette.bg, color: palette.text }}
    >
      {icon ? (
        <span className="inline-flex items-center shrink-0">{icon}</span>
      ) : (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {pulse && (
            <span
              className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
              style={{ backgroundColor: palette.dot }}
            />
          )}
          <span
            className="relative inline-flex rounded-full h-1.5 w-1.5"
            style={{ backgroundColor: palette.dot }}
          />
        </span>
      )}
      <span className="truncate">{children}</span>
    </span>
  );
}

export default StatusBadge;
