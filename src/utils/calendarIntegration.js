import { AppPermissions } from './appPermissionsPlugin.js';

const isCapacitorNative = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

export function getNextOccurrenceDate(month, day, nowMs = Date.now()) {
  const m = Math.max(1, Math.min(12, Number(month) || 1));
  const d = Math.max(1, Math.min(31, Number(day) || 1));
  const now = new Date(nowMs);
  let year = now.getFullYear();
  const candidate = new Date(year, m - 1, d, 9, 0, 0, 0);
  const todayStart = new Date(year, now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (candidate.getTime() < todayStart.getTime()) {
    year += 1;
  }
  const start = new Date(year, m - 1, d, 9, 0, 0, 0);
  const nextDay = new Date(year, m - 1, d + 1, 9, 0, 0, 0);
  const fmt = (dt) =>
    `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}`;

  return {
    year,
    month: m,
    day: d,
    yyyymmdd: fmt(start),
    nextDayYyyymmdd: fmt(nextDay),
    beginMs: start.getTime(),
    endMs: start.getTime() + 3600_000
  };
}

export function buildGoogleCalendarUrl(occ = {}) {
  const { yyyymmdd, nextDayYyyymmdd } = getNextOccurrenceDate(occ.month, occ.day);
  const title = `${occ.emoji ? `${occ.emoji} ` : ''}${occ.title || 'Special Day · Agnnu'}`;
  const details = occ.line
    ? `${occ.line} — Saved in Agnnu (Anuj & Anvesha).`
    : 'Special couple reminder from Agnnu (Anuj & Anvesha).';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${yyyymmdd}/${nextDayYyyymmdd}`,
    details,
    recur: 'RRULE:FREQ=YEARLY'
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent(occ = {}) {
  const { yyyymmdd, nextDayYyyymmdd } = getNextOccurrenceDate(occ.month, occ.day);
  const uid = `agnnu-${occ.id || `${occ.month}-${occ.day}`}@agnnu.app`;
  const summary = `${occ.emoji ? `${occ.emoji} ` : ''}${String(occ.title || 'Special Day').replace(/[\r\n,;]/g, ' ')}`;
  const description = String(occ.line || 'Special couple reminder from Agnnu').replace(/[\r\n]/g, ' ');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Agnnu//Special Dates//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART;VALUE=DATE:${yyyymmdd}`,
    `DTEND;VALUE=DATE:${nextDayYyyymmdd}`,
    'RRULE:FREQ=YEARLY',
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

export function openGoogleCalendar(occ) {
  const url = buildGoogleCalendarUrl(occ);
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return url;
}

export function downloadIcsReminder(occ) {
  if (typeof document === 'undefined') return false;
  try {
    const ics = buildIcsContent(occ);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agnnu-${String(occ.title || 'special-day').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    return true;
  } catch {
    return false;
  }
}

export async function addToPhoneCalendar(occ) {
  const next = getNextOccurrenceDate(occ.month, occ.day);
  const title = `${occ.emoji ? `${occ.emoji} ` : ''}${occ.title || 'Special Day · Agnnu'}`;
  const description = occ.line || 'Special couple reminder from Agnnu (Anuj & Anvesha).';

  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.addCalendarEvent({
        title,
        description,
        beginTime: next.beginMs,
        endTime: next.endMs,
        allDay: true,
        rrule: 'FREQ=YEARLY'
      });
      if (res?.opened) return true;
    } catch {
      // Fallback to ICS download
    }
  }
  return downloadIcsReminder(occ);
}
