export const ALARM_MODE_STORAGE_KEY = 'anvesha_alarm_mode_v1';

export const ALARM_MODE_META = [
  { id: 'both', label: 'Vibrate + Ring', shortLabel: 'Both' },
  { id: 'vibrate', label: 'Vibrate', shortLabel: 'Vibrate' },
  { id: 'ring', label: 'Ring', shortLabel: 'Ring' }
];

export const ALARM_QUICK_MSGS = [
  'Wake up! ⏰',
  'Call me now 📞',
  'Send daily photo 📸',
  'Missing you ❤️',
  'Look at your phone ✨',
  'Come online fast 🤍'
];

export const QUICK_NOTES = [
  { label: 'Good morning ☀️', text: 'Good morning jaan ☀️🤍 Have the sweetest day!' },
  { label: 'Miss you 🤍', text: 'Missing you so much right now 🤍' },
  { label: 'Ate yet? 🍽️', text: 'Did you eat properly? Take care of yourself ❤️' },
  { label: 'Reached safely?', text: 'Text me once you reach safely 🤍' },
  { label: 'Call me 📞', text: 'Free for a quick call? Wanna hear your voice 📞✨' },
  { label: 'Good night 🌙', text: 'Good night jaan 🌙🤍 Sweet dreams, love you!' }
];

export const PINGS = [
  { id: 'miss', label: 'Miss You', emoji: '🤍' },
  { id: 'hug', label: 'Hug', emoji: '🫂' },
  { id: 'kiss', label: 'Kiss', emoji: '❤️' },
  { id: 'date', label: 'Date', emoji: '✨' }
];

export const MOODS = [
  'Happy 😊',
  'Missing you 🤍',
  'Sleepy 🌙',
  'Need hugs 🫂',
  'Thinking of u ✨',
  'Obsessed 🖤'
];

export function getSavedAlarmMode() {
  try {
    const saved = localStorage.getItem(ALARM_MODE_STORAGE_KEY);
    return ['both', 'vibrate', 'ring'].includes(saved) ? saved : 'both';
  } catch {
    return 'both';
  }
}

export function saveAlarmMode(mode) {
  try {
    localStorage.setItem(ALARM_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}
