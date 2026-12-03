const CHAT_MUTED_KEY = 'agnnu_chat_muted_v1';

export const CHAT_RETENTION_OPTIONS = [
  { days: 1, label: '24 hours', shortLabel: 'Last 24h', description: 'Messages auto-clear after 1 day' },
  { days: 7, label: '7 days', shortLabel: '7 days', description: 'Keep the last week of whispers' },
  { days: 30, label: '30 days', shortLabel: '30 days', description: 'Keep a full month of chat history' },
  { days: 90, label: '90 days', shortLabel: '90 days', description: 'Store 3 months of conversations' },
  { days: 0, label: 'Forever', shortLabel: 'Saved forever', description: 'Never auto-delete messages' }
];

export const CHAT_QUICK_REACTIONS = ['❤️', '🥰', '😂', '😘', '🥹', '🔥'];

export function getRetentionOption(days) {
  const numeric = Number(days);
  return CHAT_RETENTION_OPTIONS.find((opt) => opt.days === numeric) || CHAT_RETENTION_OPTIONS[0];
}

export function getRetentionCutoffMs(days, now = Date.now()) {
  const numeric = Number(days);
  if (numeric === 0) return 0;
  const safeDays = Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
  return now - safeDays * 24 * 60 * 60 * 1000;
}

export function isChatMuted() {
  try {
    return localStorage.getItem(CHAT_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setChatMuted(muted) {
  try {
    if (muted) localStorage.setItem(CHAT_MUTED_KEY, '1');
    else localStorage.removeItem(CHAT_MUTED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function formatChatClock(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export function getChatDateGroupKey(ts) {
  if (!ts) return 'unknown';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatChatDateLabel(ts, now = Date.now()) {
  if (!ts) return 'Earlier';
  const target = new Date(ts);
  const today = new Date(now);
  const yesterday = new Date(now - 24 * 60 * 60 * 1000);
  const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (key(target) === key(today)) return 'Today';
  if (key(target) === key(yesterday)) return 'Yesterday';
  try {
    return target.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return 'Earlier';
  }
}
