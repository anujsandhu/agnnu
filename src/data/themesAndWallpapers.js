export const THEME_OPTIONS = [
  { id: 'system', label: 'Auto' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'romance', label: 'Velvet' }
];

export const BUILT_IN_WALLPAPERS = [
  {
    id: 'photo-golden-hour',
    name: 'Golden Hour',
    category: 'Photo',
    isDark: true,
    imageUrl: '/6BC0A6C9-0A2F-4EED-B668-CC75C9598CC9_1_105_c.jpeg',
    background: '#0d0407',
    preview: 'url(/6BC0A6C9-0A2F-4EED-B668-CC75C9598CC9_1_105_c.jpeg) center/cover no-repeat'
  },
  {
    id: 'photo-starlight',
    name: 'Starlight',
    category: 'Photo',
    isDark: true,
    imageUrl: '/F6CD9F51-7338-4FD8-9527-DC07C913098D_1_105_c.jpeg',
    background: '#0d0407',
    preview: 'url(/F6CD9F51-7338-4FD8-9527-DC07C913098D_1_105_c.jpeg) center/cover no-repeat'
  },
  {
    id: 'photo-braids',
    name: 'Warmth',
    category: 'Photo',
    isDark: true,
    imageUrl: '/4316140A-7135-4D72-A9FE-65826D973A9C_1_105_c.jpeg',
    background: '#0d0407',
    preview: 'url(/4316140A-7135-4D72-A9FE-65826D973A9C_1_105_c.jpeg) center/cover no-repeat'
  },
  {
    id: 'photo-glow',
    name: 'Warm Glow',
    category: 'Photo',
    isDark: true,
    imageUrl: '/E3C859BE-38D0-4CAA-8F1E-9C3F960698A3_1_105_c.jpeg',
    background: '#0d0407',
    preview: 'url(/E3C859BE-38D0-4CAA-8F1E-9C3F960698A3_1_105_c.jpeg) center/cover no-repeat'
  },
  {
    id: 'photo-daydream',
    name: 'Daydream',
    category: 'Photo',
    isDark: true,
    imageUrl: '/9FA1FFF1-75A8-406F-BD5C-2A57695A122A_1_105_c.jpeg',
    background: '#0d0407',
    preview: 'url(/9FA1FFF1-75A8-406F-BD5C-2A57695A122A_1_105_c.jpeg) 66% 42%/cover no-repeat'
  },
  {
    id: 'unsplash-starry-peaks',
    name: 'Starry Peaks',
    category: 'Unsplash',
    isDark: true,
    imageUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1600&q=85',
    background: '#080c17',
    preview:
      'url("https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-aurora',
    name: 'Aurora',
    category: 'Unsplash',
    isDark: true,
    imageUrl: 'https://images.unsplash.com/photo-1491466424936-e304919aada7?auto=format&fit=crop&w=1600&q=85',
    background: '#061214',
    preview:
      'url("https://images.unsplash.com/photo-1491466424936-e304919aada7?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-moonlit',
    name: 'Moonlit',
    category: 'Unsplash',
    isDark: true,
    imageUrl: 'https://images.unsplash.com/photo-1514897575457-c4db467cf78e?auto=format&fit=crop&w=1600&q=85',
    background: '#090914',
    preview:
      'url("https://images.unsplash.com/photo-1514897575457-c4db467cf78e?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-dark-rose',
    name: 'Dark Rose',
    category: 'Unsplash',
    isDark: true,
    imageUrl: 'https://images.unsplash.com/photo-1503135935062-b7d1f5a0690f?auto=format&fit=crop&w=1600&q=85',
    background: '#160409',
    preview:
      'url("https://images.unsplash.com/photo-1503135935062-b7d1f5a0690f?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-sakura',
    name: 'Sakura',
    category: 'Unsplash',
    isDark: false,
    imageUrl: 'https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=1600&q=85',
    background: '#2b131c',
    preview:
      'url("https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-pastel-sky',
    name: 'Pastel Sky',
    category: 'Unsplash',
    isDark: false,
    imageUrl: 'https://images.unsplash.com/photo-1503455637927-730bce8583c0?auto=format&fit=crop&w=1600&q=85',
    background: '#291722',
    preview:
      'url("https://images.unsplash.com/photo-1503455637927-730bce8583c0?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'unsplash-rain-bokeh',
    name: 'Rain Bokeh',
    category: 'Unsplash',
    isDark: true,
    imageUrl: 'https://images.unsplash.com/photo-1499184949561-704bad5f6cd6?auto=format&fit=crop&w=1600&q=85',
    background: '#0b0a10',
    preview:
      'url("https://images.unsplash.com/photo-1499184949561-704bad5f6cd6?auto=format&fit=crop&w=400&q=75") center/cover no-repeat'
  },
  {
    id: 'velvet-crimson',
    name: 'Velvet',
    category: 'Dark Romance',
    isDark: true,
    background:
      'radial-gradient(circle at 22% 18%, rgba(168, 28, 62, 0.52) 0%, transparent 52%), radial-gradient(circle at 80% 78%, rgba(110, 14, 42, 0.58) 0%, transparent 56%), linear-gradient(160deg, #120408 0%, #050203 55%, #19060d 100%)',
    preview: 'linear-gradient(135deg, #6e102a, #120408)'
  },
  {
    id: 'midnight-rose',
    name: 'Midnight',
    category: 'Dark Romance',
    isDark: true,
    background:
      'radial-gradient(circle at 50% 28%, rgba(214, 58, 96, 0.34) 0%, transparent 55%), radial-gradient(circle at 18% 82%, rgba(88, 12, 38, 0.55) 0%, transparent 52%), linear-gradient(180deg, #0b0306 0%, #030102 100%)',
    preview: 'linear-gradient(135deg, #9f2042, #070204)'
  },
  {
    id: 'soft-blush',
    name: 'Blush',
    category: 'Love',
    isDark: false,
    background:
      'radial-gradient(circle at 20% 20%, rgba(247, 198, 208, 0.85) 0%, transparent 55%), radial-gradient(circle at 82% 78%, rgba(255, 224, 214, 0.9) 0%, transparent 55%), linear-gradient(160deg, #fff5f6 0%, #fce8ec 100%)',
    preview: 'linear-gradient(135deg, #f7c6d0, #fff5f6)'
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
