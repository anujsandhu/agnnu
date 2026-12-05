export const THEME_OPTIONS = [
  { id: 'weather', label: 'Local sky' },
  { id: 'system', label: 'Device' },
  { id: 'dark', label: 'Charcoal' },
  { id: 'light', label: 'Ivory' },
  { id: 'romance', label: 'Velvet' }
];

export const BUILT_IN_WALLPAPERS = [
  {
    id: 'velvet-crimson',
    name: 'Velvet',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 22% 18%, rgba(168, 56, 84, 0.34) 0%, transparent 52%), radial-gradient(circle at 80% 78%, rgba(110, 24, 48, 0.42) 0%, transparent 56%), linear-gradient(160deg, #160B0F 0%, #0E070A 55%, #1A0C12 100%)',
    preview: 'linear-gradient(135deg, #6e2036, #160B0F)'
  },
  {
    id: 'midnight-rose',
    name: 'Charcoal',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 50% 24%, rgba(217, 138, 153, 0.14) 0%, transparent 55%), radial-gradient(circle at 18% 82%, rgba(92, 46, 58, 0.24) 0%, transparent 52%), linear-gradient(180deg, #141215 0%, #0E0D0F 100%)',
    preview: 'linear-gradient(135deg, #2B2428, #121113)'
  },
  {
    id: 'obsidian-slate',
    name: 'Noir',
    category: 'Minimal',
    isDark: true,
    background:
      'radial-gradient(circle at 20% 15%, rgba(102, 108, 138, 0.16) 0%, transparent 50%), radial-gradient(circle at 85% 85%, rgba(56, 58, 76, 0.22) 0%, transparent 55%), linear-gradient(165deg, #131316 0%, #0D0D0F 100%)',
    preview: 'linear-gradient(135deg, #2E303D, #111114)'
  },
  {
    id: 'soft-blush',
    name: 'Ivory',
    category: 'Light',
    isDark: false,
    background:
      'radial-gradient(circle at 20% 16%, rgba(217, 161, 170, 0.22) 0%, transparent 55%), radial-gradient(circle at 84% 78%, rgba(238, 224, 214, 0.6) 0%, transparent 55%), linear-gradient(165deg, #FAF6F2 0%, #F4ECE7 100%)',
    preview: 'linear-gradient(135deg, #F6E9E6, #FAF6F2)'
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
