export const THEME_OPTIONS = [
  { id: 'system', label: 'Auto' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'romance', label: 'Velvet' }
];

export const BUILT_IN_WALLPAPERS = [
  {
    id: 'velvet-crimson',
    name: 'Velvet',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 22% 18%, rgba(168, 28, 62, 0.52) 0%, transparent 52%), radial-gradient(circle at 80% 78%, rgba(110, 14, 42, 0.58) 0%, transparent 56%), linear-gradient(160deg, #120408 0%, #050203 55%, #19060d 100%)',
    preview: 'linear-gradient(135deg, #6e102a, #120408)'
  },
  {
    id: 'midnight-rose',
    name: 'Midnight',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 50% 28%, rgba(214, 58, 96, 0.34) 0%, transparent 55%), radial-gradient(circle at 18% 82%, rgba(88, 12, 38, 0.55) 0%, transparent 52%), linear-gradient(180deg, #0b0306 0%, #030102 100%)',
    preview: 'linear-gradient(135deg, #9f2042, #070204)'
  },
  {
    id: 'obsidian-slate',
    name: 'Obsidian',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 20% 15%, rgba(82, 92, 145, 0.28) 0%, transparent 50%), radial-gradient(circle at 85% 85%, rgba(44, 48, 78, 0.36) 0%, transparent 55%), linear-gradient(165deg, #0c0d13 0%, #060609 100%)',
    preview: 'linear-gradient(135deg, #323752, #07080d)'
  },
  {
    id: 'soft-blush',
    name: 'Blush',
    category: 'Light',
    isDark: false,
    background:
      'radial-gradient(circle at 20% 20%, rgba(247, 198, 208, 0.85) 0%, transparent 55%), radial-gradient(circle at 82% 78%, rgba(255, 224, 214, 0.9) 0%, transparent 55%), linear-gradient(160deg, #fff5f6 0%, #fce8ec 100%)',
    preview: 'linear-gradient(135deg, #f7c6d0, #fff5f6)'
  },
  {
    id: 'art-twilight',
    name: 'Twilight',
    category: 'Abstract',
    isDark: true,
    imageUrl: '/us-cards/hero.webp',
    background: '#160a14',
    preview: 'url(/us-cards/hero.webp) center/cover no-repeat'
  },
  {
    id: 'art-cloud',
    name: 'Pastel',
    category: 'Abstract',
    isDark: false,
    imageUrl: '/us-cards/mood.webp',
    background: '#2a1824',
    preview: 'url(/us-cards/mood.webp) center/cover no-repeat'
  },
  {
    id: 'art-horizon',
    name: 'Horizon',
    category: 'Scenic',
    isDark: false,
    imageUrl: '/us-cards/bucket.webp',
    background: '#26151b',
    preview: 'url(/us-cards/bucket.webp) center/cover no-repeat'
  },
  {
    id: 'art-lanterns',
    name: 'Lanterns',
    category: 'Scenic',
    isDark: true,
    imageUrl: '/us-cards/specialdays.webp',
    background: '#140c16',
    preview: 'url(/us-cards/specialdays.webp) center/cover no-repeat'
  }
];

export const DEFAULT_WALLPAPER = {
  id: BUILT_IN_WALLPAPERS[0].id,
  customUrl: null
};

export const DARK_ROMANCE_LINES = [
  'You are my favorite obsession 🥀',
  'Even in the dark, my eyes find you 🖤',
  'Every shadow feels warm with you',
  'Yours in every quiet midnight hour 🕯️',
  'Pulled toward you like gravity 🥀',
  'My heart beats slower when you are near',
  'You are the secret I never want to keep',
  'Come closer, stay a little longer 🖤',
  'Bound to you in every lifetime 🌹',
  'Midnight looks softer in your eyes'
];

export const DARK_ROMANCE_PINGS = [
  { id: 'obsessed', label: 'Obsessed', emoji: '🥀' },
  { id: 'craving', label: 'Come Close', emoji: '🖤' },
  { id: 'midnight', label: 'Midnight Kiss', emoji: '💋' },
  { id: 'candle', label: 'Hold Me', emoji: '🕯️' }
];
