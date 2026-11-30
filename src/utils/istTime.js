import { MONTH_MILESTONE_LINES, YEAR_MILESTONE_LINES } from '../data/portraits.js';

export const PROPOSE_DATE_IST_MS = Date.parse('2026-11-18T00:00:00+05:30');

export function formatOrdinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

export function getIstMilestone(nowMs = Date.now()) {
  if (nowMs < PROPOSE_DATE_IST_MS) return null;
  // IST is strictly UTC+05:30 with no daylight saving
  const ist = new Date(nowMs + 5.5 * 3600 * 1000);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth() + 1;
  const d = ist.getUTCDate();
  if (d !== 18) return null;

  const totalMonths = (y - 2026) * 12 + (m - 11);
  if (totalMonths < 1) return null;

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  if (remMonths === 0) {
    const ordYear = formatOrdinal(years);
    return {
      key: dateKey,
      badge: `${ordYear} Anniversary`,
      title: `Happy ${ordYear} Anniversary`,
      line: YEAR_MILESTONE_LINES[(years - 1) % YEAR_MILESTONE_LINES.length]
    };
  }

  if (years >= 1) {
    const yLabel = `${years} ${years === 1 ? 'Year' : 'Years'}`;
    const mLabel = `${remMonths} ${remMonths === 1 ? 'Month' : 'Months'}`;
    return {
      key: dateKey,
      badge: `${yLabel} · ${mLabel}`,
      title: `${yLabel} & ${mLabel} Together`,
      line: MONTH_MILESTONE_LINES[totalMonths % MONTH_MILESTONE_LINES.length]
    };
  }

  if (totalMonths === 6) {
    return {
      key: dateKey,
      badge: '6 Months',
      title: 'Happy 6 Months Together',
      line: 'Half a year of us, and you still take my breath away.'
    };
  }

  const mWord = totalMonths === 1 ? 'Month' : 'Months';
  return {
    key: dateKey,
    badge: `${totalMonths} ${mWord}`,
    title: `Happy ${totalMonths} ${mWord} Together`,
    line: totalMonths === 1
      ? MONTH_MILESTONE_LINES[0]
      : MONTH_MILESTONE_LINES[(totalMonths - 1) % MONTH_MILESTONE_LINES.length]
  };
}

export function getIstStatus(nowMs = Date.now()) {
  const diffMs = Math.max(0, nowMs - PROPOSE_DATE_IST_MS);
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const dayWord = days === 1 ? 'day' : 'days';
  const milestone = getIstMilestone(nowMs);

  return {
    days,
    dayLabel: milestone ? `Day ${formatOrdinal(days)} · ${milestone.badge}` : `Day ${formatOrdinal(days)}`,
    liveText: `${days} ${dayWord} · ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s IST`,
    milestone
  };
}
