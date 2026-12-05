export const NOTIFICATION_TABS = Object.freeze({
  chat: 'couple',
  connection: 'couple',
  signal: 'couple',
  reflection: 'couple',
  plans: 'couple',
  letters: 'couple',
  checkin: 'checkin',
  study: 'study',
  'study-reminder': 'study',
  'study-tests': 'study',
  album: 'portrait',
  settings: 'couple',
  update: 'couple'
});

export const NOTIFICATION_QUERY = 'agnnuNotice';
export const NOTIFICATION_ACTION = 'agnnu:notification-action';
const HIGHLIGHT_MS = 3600;

export function normalizeNotificationTarget(value) {
  if (typeof value?.target !== 'string' || !Object.hasOwn(NOTIFICATION_TABS, value.target)) return null;
  const normalized = { target: value.target };
  if (typeof value.itemId === 'string' && /^[a-zA-Z0-9_.:-]{1,180}$/.test(value.itemId)) normalized.itemId = value.itemId;
  if (value.slot === 'morning' || value.slot === 'evening') normalized.slot = value.slot;
  if (typeof value.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.dateKey)) {
    const date = new Date(`${value.dateKey}T00:00:00Z`);
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value.dateKey) {
      normalized.dateKey = value.dateKey;
    }
  }
  return normalized;
}

export function targetForTyping(context) {
  if (context === 'alarm') return { target: 'signal' };
  if (context === 'note' || context === 'love-note') return { target: 'letters' };
  if (context === 'bucket') return { target: 'plans' };
  if (context === 'question') return { target: 'reflection' };
  if (context === 'daily') return { target: 'checkin' };
  return { target: 'chat' };
}

export function targetForPhotoActivity(activity) {
  if (activity.destination?.activityId === activity.id) {
    const destination = normalizeNotificationTarget(activity.destination);
    if (destination) return destination;
  }
  if (activity.label?.startsWith('Morning photo')) return { target: 'checkin', slot: 'morning' };
  if (activity.label?.startsWith('Evening photo')) return { target: 'checkin', slot: 'evening' };
  return { target: 'album' };
}

export function targetForLocalNotification(notification) {
  const target = normalizeNotificationTarget(notification?.extra);
  if (target) return target;
  const { id, title = '', body = '', channelId } = notification || {};
  if (id === 1001 || id === 1003) return { target: 'checkin', slot: 'morning' };
  if (id === 1002 || id === 1004) return { target: 'checkin', slot: 'evening' };
  if (id === 1005) return { target: 'reflection' };
  if (id >= 2000 && id < 2100) return { target: 'plans' };
  if (id >= 5100 && id <= 5149) return { target: 'study-reminder' };
  if (id === 7201 || ['agnnu_app_updates_v1', 'agnnu_app_updates_v2'].includes(channelId)) return { target: 'update' };
  const label = String(title).toLowerCase();
  if (label.includes('sent a message') || label.includes('is typing')) return { target: 'chat' };
  if (label.includes('buzzing') || channelId?.startsWith('anvesha_alarm')) return { target: 'signal' };
  if (label.includes('sent a photo')) return targetForPhotoActivity({ label: body });
  if (label.includes('study')) return { target: 'study' };
  return { target: 'connection' };
}

export function highlightNotification(node, token, { scroll = true, onFinish } = {}) {
  const detail = node.closest('details');
  if (detail && !detail.open) detail.open = true;
  if (scroll) {
    node.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }
  node.dataset.notificationHighlight = String(token);
  const clear = () => {
    if (node.dataset.notificationHighlight === String(token)) delete node.dataset.notificationHighlight;
  };
  const timer = setTimeout(() => { clear(); onFinish?.(); }, HIGHLIGHT_MS);
  return () => { clearTimeout(timer); clear(); };
}
