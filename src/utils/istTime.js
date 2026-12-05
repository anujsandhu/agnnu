import { MONTH_MILESTONE_LINES, YEAR_MILESTONE_LINES } from '../data/portraits.js';

export const PROPOSE_DATE_IST_MS = Date.parse('2026-11-18T00:00:00+05:30');
const IST_OFFSET_MS = 5.5 * 3600 * 1000;

export const DAILY_QUESTIONS = [
  'What made you smile the most today?',
  'Where should our next spontaneous date be?',
  'One little moment of ours you still replay?',
  'What song reminds you of me right now?',
  'What is one thing we must do before this year ends?',
  'What do you miss most when we are apart?',
  'If we had 24 free hours right now, what would we do?'
];

const BUILT_IN_OCCASIONS = [
  { id: 'occ-newyear', title: 'New Year Together', month: 1, day: 1, emoji: '🎆', line: 'Starting a brand new year holding your hand.' },
  { id: 'occ-rose', title: 'Rose Day', month: 2, day: 7, emoji: '🌹', line: 'A thousand roses still fall short of you.' },
  { id: 'occ-propose-wk', title: 'Valentine Propose Day', month: 2, day: 8, emoji: '💍', line: 'Every day I would propose to you all over again.' },
  { id: 'occ-choc', title: 'Chocolate Day', month: 2, day: 9, emoji: '🍫', line: 'You are sweeter than every chocolate in the world.' },
  { id: 'occ-teddy', title: 'Teddy Day', month: 2, day: 10, emoji: '🧸', line: 'Sending you the warmest, tightest cuddle today.' },
  { id: 'occ-promise', title: 'Promise Day', month: 2, day: 11, emoji: '🤞', line: 'I promise to keep choosing you, gently and always.' },
  { id: 'occ-hug', title: 'Hug Day', month: 2, day: 12, emoji: '🫂', line: 'Saving the longest hug just for you.' },
  { id: 'occ-kiss', title: 'Kiss Day', month: 2, day: 13, emoji: '💋', line: 'Counting down until I can kiss you for real.' },
  { id: 'occ-valentine', title: "Valentine's Day", month: 2, day: 14, emoji: '❤️', line: "Happy Valentine's Day, my forever favorite person." },
  { id: 'occ-proposeday', title: 'Our Propose Day', month: 11, day: 18, emoji: '✨', line: 'The day everything changed for the best — 18 Nov 2026.' },
  { id: 'occ-xmas', title: 'Christmas Together', month: 12, day: 25, emoji: '🎄', line: 'All I ever wanted under any tree is you.' }
];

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

export function getIstParts(nowMs = Date.now()) {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth() + 1,
    day: ist.getUTCDate(),
    hour: ist.getUTCHours(),
    minute: ist.getUTCMinutes(),
    second: ist.getUTCSeconds()
  };
}

export function getIstDateKey(nowMs = Date.now()) {
  const { year, month, day } = getIstParts(nowMs);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getCurrentCheckinSlot(nowMs = Date.now()) {
  const { hour } = getIstParts(nowMs);
  return hour < 16 ? 'morning' : 'evening';
}

export function getIstTimeGreeting(nowMs = Date.now()) {
  const { hour } = getIstParts(nowMs);
  if (hour >= 5 && hour < 12) {
    return {
      period: 'morning',
      title: 'Good morning',
      buttonLabel: 'Send morning note',
      subtitle: 'Start her morning gently',
      quickMsg: 'Good morning jaan ☀️🤍 Hope your day shines!'
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      period: 'afternoon',
      title: 'Thinking of you',
      buttonLabel: 'Send check-in',
      subtitle: 'Quiet check-in mid-day',
      quickMsg: 'Just checking in — did you eat yet? 🤍'
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      period: 'evening',
      title: 'Good evening',
      buttonLabel: 'Send evening note',
      subtitle: 'Winding down the day together',
      quickMsg: 'Good evening my favorite person ✨❤️'
    };
  }
  return {
    period: 'night',
    title: 'Good night',
    buttonLabel: 'Send good night',
    subtitle: 'Before you fall asleep',
    quickMsg: 'Good night jaan 🌙🤍 Sweet dreams, love you!'
  };
}

export function getIstMilestone(nowMs = Date.now()) {
  if (nowMs < PROPOSE_DATE_IST_MS) return null;
  const { year: y, month: m, day: d } = getIstParts(nowMs);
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

function getNextOccurrenceMs(month, day, nowMs = Date.now()) {
  const { year, month: curM, day: curD } = getIstParts(nowMs);
  const targetYear = (month > curM || (month === curM && day >= curD)) ? year : year + 1;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    targetYear,
    isToday: month === curM && day === curD,
    epochMs: Date.parse(`${targetYear}-${mm}-${dd}T00:00:00+05:30`)
  };
}

function formatCountdown(targetMs, nowMs, isToday) {
  if (isToday) return 'Today!';
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (days >= 1) return `${days}d ${hours}h`;
  return `${hours}h ${mins}m`;
}

export function getUpcomingOccasions(customDates = [], nowMs = Date.now()) {
  const { year, month, day } = getIstParts(nowMs);

  // Next 18th monthly milestone
  let next18Month = day <= 18 ? month : month + 1;
  let next18Year = year;
  if (next18Month > 12) {
    next18Month = 1;
    next18Year += 1;
  }
  const totalMonths = (next18Year - 2026) * 12 + (next18Month - 11);
  const items = [];

  if (totalMonths >= 1) {
    const mm = String(next18Month).padStart(2, '0');
    const epochMs = Date.parse(`${next18Year}-${mm}-18T00:00:00+05:30`);
    const isToday = day === 18;
    const years = Math.floor(totalMonths / 12);
    const rem = totalMonths % 12;
    const label = rem === 0
      ? `${formatOrdinal(years)} Year Anniversary`
      : years >= 1
        ? `${years}Y ${rem}M Together`
        : `${totalMonths} ${totalMonths === 1 ? 'Month' : 'Months'} Together`;

    items.push({
      id: `month-18-${next18Year}-${next18Month}`,
      title: label,
      emoji: rem === 0 ? '💍' : '🥂',
      line: rem === 0 ? YEAR_MILESTONE_LINES[0] : MONTH_MILESTONE_LINES[(totalMonths - 1) % MONTH_MILESTONE_LINES.length],
      month: next18Month,
      day: 18,
      isToday,
      targetMs: epochMs,
      countdown: formatCountdown(epochMs, nowMs, isToday),
      isCustom: false
    });
  }

  for (const occ of BUILT_IN_OCCASIONS) {
    // Avoid duplicating 18 Nov if already added as the 18th monthly/yearly entry
    if (occ.month === 11 && occ.day === 18 && next18Month === 11) continue;
    const { isToday, epochMs } = getNextOccurrenceMs(occ.month, occ.day, nowMs);
    items.push({
      ...occ,
      isToday,
      targetMs: epochMs,
      countdown: formatCountdown(epochMs, nowMs, isToday),
      isCustom: false
    });
  }

  for (const custom of customDates) {
    const m = Number(custom.month);
    const d = Number(custom.day);
    if (!m || !d) continue;
    const { isToday, epochMs } = getNextOccurrenceMs(m, d, nowMs);
    items.push({
      id: custom.id,
      title: custom.title,
      emoji: custom.emoji || '💝',
      line: custom.line || `Special day: ${custom.title}`,
      month: m,
      day: d,
      isToday,
      targetMs: epochMs,
      countdown: formatCountdown(epochMs, nowMs, isToday),
      isCustom: true
    });
  }

  return items.sort((a, b) => {
    if (a.isToday !== b.isToday) return a.isToday ? -1 : 1;
    return a.targetMs - b.targetMs;
  });
}

export function getTodaysQuestion(nowMs = Date.now()) {
  const { year, month, day } = getIstParts(nowMs);
  const dayKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const daysSinceEpoch = Math.floor((nowMs + IST_OFFSET_MS) / 86400000);
  return {
    dayKey,
    question: DAILY_QUESTIONS[Math.abs(daysSinceEpoch) % DAILY_QUESTIONS.length]
  };
}

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceLabel(km) {
  if (km == null || Number.isNaN(km)) return null;
  if (km < 0.02) return 'Right beside each other 🤍';
  if (km < 1) return `${Math.max(15, Math.round(km * 1000))} m apart`;
  if (km < 10) return `${km.toFixed(1)} km apart`;
  return `${Math.round(km)} km apart`;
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
    dateKey: getIstDateKey(nowMs),
    days,
    dayLabel: milestone ? `Day ${formatOrdinal(days)} · ${milestone.badge}` : `Day ${formatOrdinal(days)}`,
    liveText: `${days} ${dayWord} · ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s IST`,
    milestone,
    greeting: getIstTimeGreeting(nowMs)
  };
}
