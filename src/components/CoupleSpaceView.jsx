import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  BellOff,
  CalendarHeart,
  Camera,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Heart,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  MessageCircleHeart,
  Navigation,
  Palette,
  Plus,
  Sparkles,
  StickyNote,
  Sun,
  Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import {
  addBucketItem,
  addLoveNote,
  addSpecialDate,
  deleteBucketItem,
  deleteLoveNote,
  deleteSpecialDate,
  isFirebaseConfigured,
  saveDailyAnswer,
  saveSecretWhisper,
  sendChatMessage,
  sendCouplePing,
  subscribeBucketList,
  subscribeLoveNotes,
  toggleBucketItem,
  updatePartnerMood,
  updateSharedWallpaper
} from '../services/firestore.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import {
  BUILT_IN_WALLPAPERS,
  DARK_ROMANCE_PINGS,
  THEME_OPTIONS
} from '../data/themesAndWallpapers.js';
import {
  formatDistanceLabel,
  getTodaysQuestion,
  getUpcomingOccasions,
  haversineDistanceKm
} from '../utils/istTime.js';

const MOODS = ['Happy 😊', 'Missing you 🤍', 'Sleepy 🌙', 'Need hugs 🫂', 'Thinking of u ✨', 'Obsessed 🖤'];

const PINGS = [
  { id: 'miss', label: 'Miss You', emoji: '🤍' },
  { id: 'hug', label: 'Send Hug', emoji: '🫂' },
  { id: 'kiss', label: 'Send Kiss', emoji: '❤️' },
  { id: 'date', label: 'Date Soon', emoji: '✨' }
];

const ONE_CLICK_MSGS = [
  { label: 'Good Morning ☀️', text: 'Good morning jaan ☀️🤍 Have the sweetest day!' },
  { label: 'Miss You 🤍', text: 'Missing you so much right now 🤍' },
  { label: 'Ate Yet? 🍽️', text: 'Did you eat properly? Take care of yourself ❤️' },
  { label: 'Reached Safe? 🛵', text: 'Text me once you reach safely 🤍' },
  { label: 'Call Me 📞', text: 'Free for a quick call? Wanna hear your voice 📞✨' },
  { label: 'Good Night 🌙', text: 'Good night jaan 🌙🤍 Sweet dreams, love you!' }
];

function formatRelative(ts) {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function CoupleSpaceView({
  me,
  onSwitchMe,
  coupleState,
  specialDates,
  istStatus,
  sharingLocation,
  locationError,
  onToggleLocation,
  notifEnabled,
  onToggleNotif,
  themePref,
  onChangeTheme,
  resolvedTheme,
  onLock,
  haptic
}) {
  const [bucketList, setBucketList] = useState([]);
  const [loveNotes, setLoveNotes] = useState([]);
  const [newDateText, setNewDateText] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [dailyDraft, setDailyDraft] = useState('');
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [whisperDraft, setWhisperDraft] = useState('');
  const [whisperRevealed, setWhisperRevealed] = useState(false);
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);
  const [wallpaperCamOpen, setWallpaperCamOpen] = useState(false);
  const [sentBadge, setSentBadge] = useState('');
  const isCloudLive = isFirebaseConfigured();

  useEffect(() => {
    const unsubBucket = subscribeBucketList(setBucketList);
    const unsubNotes = subscribeLoveNotes(setLoveNotes);
    return () => {
      unsubBucket?.();
      unsubNotes?.();
    };
  }, []);

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const partnerName = me === 'anuj' ? 'Anvesha' : 'Anuj';
  const myMood = coupleState?.moods?.[me] || 'Happy 😊';
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const lastPing = coupleState?.lastPing;
  const activeWallpaper = coupleState?.wallpaper || { id: BUILT_IN_WALLPAPERS[0].id, customUrl: null };
  const safeCustomWallpaperUrl = sanitizeImageUrl(activeWallpaper.customUrl);
  const secretWhisper = coupleState?.secretWhisper || null;

  const myLoc = coupleState?.locations?.[me];
  const partnerLoc = coupleState?.locations?.[partnerKey];
  const distanceKm = useMemo(() => {
    if (!myLoc?.lat || !myLoc?.lng || !partnerLoc?.lat || !partnerLoc?.lng) return null;
    return haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng);
  }, [myLoc, partnerLoc]);
  const distanceLabel = formatDistanceLabel(distanceKm);

  const upcomingOccasions = useMemo(
    () => getUpcomingOccasions(specialDates).slice(0, 6),
    [specialDates, istStatus.days]
  );

  const dailyPrompt = useMemo(() => getTodaysQuestion(), [istStatus.days]);
  const myAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[me] || '';
  const partnerAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[partnerKey] || '';

  const flashSent = (label) => {
    setSentBadge(label);
    setTimeout(() => setSentBadge(''), 2000);
  };

  const handleSendPing = async (ping) => {
    haptic?.(12);
    confetti({
      particleCount: 28,
      spread: 55,
      origin: { y: 0.35 },
      colors: resolvedTheme === 'romance'
        ? ['#e88d9c', '#9d174d', '#ffffff']
        : ['#eab6aa', '#ffffff', '#f48fb1']
    });
    await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
    flashSent(`Sent ${ping.emoji}`);
  };

  const handleQuickMessage = async (label, text) => {
    haptic?.(10);
    await Promise.all([
      sendChatMessage({ sender: me, text }),
      sendCouplePing(me, label)
    ]);
    flashSent(`Sent "${label}"`);
  };

  const handleSelectWallpaper = async (presetId) => {
    haptic?.(8);
    await updateSharedWallpaper({ id: presetId, customUrl: null, updatedBy: me });
    const chosen = BUILT_IN_WALLPAPERS.find((w) => w.id === presetId);
    flashSent(chosen ? `Wallpaper: ${chosen.name}` : 'Wallpaper updated');
  };

  const uploadWallpaperFile = async (file) => {
    if (!file) return;

    haptic?.(10);
    setUploadingWallpaper(true);
    try {
      const { src: localDataUrl } = await compressImageForCache(file);
      let finalUrl = localDataUrl;
      if (isCloudinaryConfigured()) {
        try {
          const uploaded = await uploadToCloudinary(localDataUrl);
          finalUrl = uploaded.secureUrl;
        } catch (err) {
          console.warn('Wallpaper upload failed, using compressed image:', err);
        }
      }
      await updateSharedWallpaper({ id: 'custom', customUrl: finalUrl, updatedBy: me });
      flashSent('Shared wallpaper set ✨');
    } finally {
      setUploadingWallpaper(false);
    }
  };

  const handleUploadWallpaper = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await uploadWallpaperFile(file);
  };

  const handleSaveWhisper = async (e) => {
    e.preventDefault();
    if (!whisperDraft.trim()) return;
    haptic?.(10);
    const text = whisperDraft;
    setWhisperDraft('');
    setWhisperRevealed(false);
    confetti({
      particleCount: 24,
      spread: 50,
      origin: { y: 0.4 },
      colors: ['#e88d9c', '#881337', '#ffffff']
    });
    await saveSecretWhisper(me, text);
    flashSent('Whisper sealed 🕯️');
  };

  const handleAddBucket = async (e) => {
    e.preventDefault();
    if (!newDateText.trim()) return;
    haptic?.(8);
    const text = newDateText;
    setNewDateText('');
    await addBucketItem(text, me);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    haptic?.(8);
    const text = newNoteText;
    setNewNoteText('');
    await addLoveNote(text, me);
  };

  const handleSaveDaily = async (e) => {
    e.preventDefault();
    if (!dailyDraft.trim()) return;
    haptic?.(8);
    const text = dailyDraft;
    setDailyDraft('');
    await saveDailyAnswer(dailyPrompt.dayKey, me, text);
  };

  const handleAddOccasion = async (e) => {
    e.preventDefault();
    if (!occTitle.trim() || !occDate) return;
    const [, m, d] = occDate.split('-').map(Number);
    if (!m || !d) return;
    haptic?.(8);
    await addSpecialDate({ title: occTitle, month: m, day: d, emoji: '💝' });
    setOccTitle('');
    setOccDate('');
  };

  return (
    <section
      className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]"
    >
      {/* Header */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-editorial m-0 text-[18px] font-medium italic text-[var(--text-primary)]">
              Anuj &amp; Anvesha
            </h1>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                isCloudLive
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-[var(--input-bg)] text-[var(--text-muted)]'
              }`}
            >
              {isCloudLive ? 'Synced Live' : 'Local Preview'}
            </span>
          </div>
          <p className="font-mono-num m-0 mt-0.5 text-[10.5px] text-[var(--accent)]">
            18 Nov 2026 · {istStatus.liveText}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              onSwitchMe();
            }}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
          >
            You: <span className="font-semibold text-[var(--accent)]">{me === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Lock app"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
        </div>
        </div>
      </header>

      {/* Scrollable Couple Cards (1-col mobile, 2-3 col laptop grid) */}
      <div
        className="flex-1 overflow-y-auto px-3.5 py-3.5 md:px-6 md:py-5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-4 lg:grid-cols-3">
        {/* Greeting + Notifications + Live Distance Card */}
        <div className="rounded-2xl border border-black/8 bg-white/95 p-3.5 text-[#0b0b0e] shadow-[0_12px_30px_rgba(0,0,0,0.3)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8f473a]">
                <Sun className="h-3.5 w-3.5" />
                <span>{istStatus.greeting.title}</span>
              </div>
              <p className="m-0 mt-0.5 text-[12px] text-[#0b0b0e]/65">{istStatus.greeting.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onToggleNotif}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                notifEnabled ? 'bg-[#0b0b0e] text-white' : 'bg-[#f0f0f4] text-[#0b0b0e]/70'
              }`}
            >
              {notifEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
              <span>{notifEnabled ? 'Alerts On' : 'Alerts Off'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
            className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0b0b0e] text-[12px] font-semibold text-white active:scale-[0.985]"
          >
            <MessageCircleHeart className="h-4 w-4" />
            <span>Send “{istStatus.greeting.title}” in 1 Click</span>
          </button>

          {/* Live Distance & GPS Sharing */}
          <div className="mt-3 border-t border-black/8 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f9efed] text-[#8f473a]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[12.5px] font-bold text-[#0b0b0e]">
                    {distanceLabel || (sharingLocation ? 'Waiting for partner location...' : 'Live Distance Off')}
                  </div>
                  <div className="text-[11px] text-[#0b0b0e]/55">
                    {partnerLoc?.updatedAt
                      ? `${partnerName} updated ${formatRelative(partnerLoc.updatedAt)}`
                      : `${partnerName} hasn't shared location yet`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleLocation}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  sharingLocation ? 'bg-emerald-600 text-white' : 'bg-[#f0f0f4] text-[#0b0b0e]'
                }`}
              >
                <Navigation className="h-3 w-3" />
                <span>{sharingLocation ? 'Sharing' : 'Share GPS'}</span>
              </button>
            </div>

            {locationError && (
              <div className="mt-1.5 text-[11px] font-medium text-red-600">{locationError}</div>
            )}

            {partnerLoc?.lat && partnerLoc?.lng && (
              <a
                href={`https://maps.google.com/?q=${partnerLoc.lat},${partnerLoc.lng}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#8f473a] underline underline-offset-2"
              >
                <span>Open {partnerName}&apos;s location in Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Theme + Whole-App Shared Love & Dark Romance Wallpapers */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
              <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Theme &amp; App Wallpaper
              </h2>
            </div>
            {sentBadge && (
              <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent)]">
                {sentBadge}
              </span>
            )}
          </div>

          {/* Theme Switcher: System, Dark, Light, Dark Romance */}
          <div
            className="grid grid-cols-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1"
            role="group"
            aria-label="App theme"
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePref === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onChangeTheme(opt.id);
                  }}
                  className={`h-8 rounded-lg px-1 text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <p className="m-0 mt-2 text-[11px] text-[var(--text-muted)]">
            Shared Love &amp; Dark Romance wallpaper across Portrait, Chat &amp; Us
          </p>

          {/* Wallpaper Swatches + Custom Upload */}
          <div className="mt-2.5 grid grid-cols-4 gap-2">
            {BUILT_IN_WALLPAPERS.map((wp) => {
              const isSelected = activeWallpaper.id === wp.id && !activeWallpaper.customUrl;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => handleSelectWallpaper(wp.id)}
                  className={`group relative flex h-16 flex-col justify-end overflow-hidden rounded-xl p-1.5 text-left transition-transform active:scale-95 ${
                    isSelected
                      ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-transparent'
                      : 'border border-[var(--border-subtle)]'
                  }`}
                  style={{ background: wp.preview }}
                >
                  <span className="rounded bg-black/45 px-1 py-0.5 text-[9px] font-semibold leading-tight text-white backdrop-blur-sm">
                    {wp.name}
                  </span>
                </button>
              );
            })}

            {/* Camera Capture Wallpaper Tile */}
            <button
              type="button"
              disabled={uploadingWallpaper}
              onClick={() => {
                haptic?.(8);
                setWallpaperCamOpen(true);
              }}
              className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1 text-center text-[var(--text-primary)] active:scale-95 disabled:opacity-45"
            >
              <Camera className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-[9.5px] font-semibold">Click Photo</span>
            </button>

            {/* Custom Uploaded Shared Wallpaper */}
            <label
              className={`relative flex h-16 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--input-bg)] p-1 text-center text-[var(--text-primary)] ${
                safeCustomWallpaperUrl ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
              style={
                safeCustomWallpaperUrl
                  ? {
                      backgroundImage: `linear-gradient(rgba(0,0,0,0.35), rgba(0,0,0,0.55)), url(${safeCustomWallpaperUrl})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center'
                    }
                  : undefined
              }
            >
              {uploadingWallpaper ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              ) : (
                <ImagePlus className={`h-4 w-4 ${safeCustomWallpaperUrl ? 'text-white' : 'text-[var(--accent)]'}`} />
              )}
              <span className={`text-[9.5px] font-semibold ${safeCustomWallpaperUrl ? 'text-white' : ''}`}>
                {uploadingWallpaper ? 'Saving...' : safeCustomWallpaperUrl ? 'Change Own' : '+ Gallery'}
              </span>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploadingWallpaper}
                onChange={handleUploadWallpaper}
              />
            </label>
          </div>
        </div>

        {/* Dark Romance: Secret Sealed Whisper */}
        <div className="rounded-2xl border border-[#e88d9c]/30 bg-[linear-gradient(145deg,rgba(46,10,20,0.88),rgba(17,6,11,0.92))] p-3.5 text-[#fdf2f4] shadow-[0_12px_30px_rgba(40,6,16,0.35)] backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-[#e88d9c]" />
              <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#f9d7de]">
                Dark Romance · Secret Whisper
              </h2>
            </div>
            {secretWhisper?.text && (
              <button
                type="button"
                onClick={() => {
                  haptic?.(6);
                  setWhisperRevealed((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[#f9d7de]"
              >
                {whisperRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                <span>{whisperRevealed ? 'Hide' : 'Unseal'}</span>
              </button>
            )}
          </div>

          {secretWhisper?.text ? (
            <button
              type="button"
              onClick={() => {
                haptic?.(8);
                setWhisperRevealed((v) => !v);
              }}
              className="mb-2.5 block w-full rounded-xl border border-[#e88d9c]/25 bg-black/35 p-3 text-left"
            >
              <p
                className={`font-editorial m-0 text-[14px] italic leading-relaxed text-white transition-all duration-300 ${
                  whisperRevealed ? 'blur-none select-text' : 'blur-[5px] select-none'
                }`}
              >
                “{secretWhisper.text}”
              </p>
              <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-[#e88d9c]/85">
                <span>
                  {whisperRevealed
                    ? `— ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'}`
                    : `Sealed whisper from ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'} · Tap to read 🕯️`}
                </span>
                <span>{formatRelative(secretWhisper.at)}</span>
              </div>
            </button>
          ) : (
            <p className="m-0 mb-2.5 text-[12px] italic text-white/65">
              Leave a midnight secret whisper only the two of you can unseal.
            </p>
          )}

          <form onSubmit={handleSaveWhisper} className="flex items-center gap-2">
            <input
              type="text"
              value={whisperDraft}
              onChange={(e) => setWhisperDraft(e.target.value)}
              placeholder="Write a dark romance whisper..."
              className="h-9 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/45 px-3 text-[12px] text-white placeholder:text-white/40 focus:border-[#e88d9c]/60 focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!whisperDraft.trim()}
              className="h-9 shrink-0 rounded-xl bg-[#e88d9c] px-3 text-[12px] font-semibold text-[#1b070c] disabled:opacity-40"
            >
              Seal 🕯️
            </button>
          </form>
        </div>

        {/* One-Click Quick Messages */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              One-Click Quick Messages
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {ONE_CLICK_MSGS.map((item) => (
              <motion.button
                key={item.label}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => handleQuickMessage(item.label, item.text)}
                className="flex h-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] active:opacity-80"
              >
                {item.label}
              </motion.button>
            ))}
          </div>
        </div>

        {/* Automatic Special Occasion Countdowns */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center gap-1.5">
            <CalendarHeart className="h-3.5 w-3.5 text-[var(--accent)]" />
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Special Occasion Countdowns
            </h2>
          </div>

          <div className="space-y-2">
            {upcomingOccasions.map((occ) => (
              <div
                key={occ.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  occ.isToday
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15'
                    : 'border-[var(--border-subtle)] bg-[var(--input-bg)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-[17px] leading-none">{occ.emoji}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{occ.title}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {String(occ.day).padStart(2, '0')}/{String(occ.month).padStart(2, '0')} · IST
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      occ.isToday
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'bg-[var(--surface-card)] text-[var(--accent)]'
                    }`}
                  >
                    {occ.countdown}
                  </span>
                  {occ.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(6);
                        deleteSpecialDate(occ.id);
                      }}
                      aria-label="Delete special date"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddOccasion} className="mt-2.5 grid grid-cols-[1fr_auto_auto] gap-1.5">
            <input
              type="text"
              value={occTitle}
              onChange={(e) => setOccTitle(e.target.value)}
              placeholder="Birthday / First Meet..."
              className="h-9 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
            />
            <input
              type="date"
              value={occDate}
              onChange={(e) => setOccDate(e.target.value)}
              aria-label="Special occasion date"
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2 text-[11.5px] text-[var(--text-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!occTitle.trim() || !occDate}
              aria-label="Add special occasion"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Live Touch Pings & Moods */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Touch Pings &amp; Mood
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              {partnerName}: <strong className="text-[var(--accent)]">{partnerMood}</strong>
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PINGS.map((ping) => (
              <motion.button
                key={ping.id}
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={() => handleSendPing(ping)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] py-2 text-[var(--text-primary)]"
              >
                <span className="text-[17px] leading-none">{ping.emoji}</span>
                <span className="text-[10px] font-medium">{ping.label}</span>
              </motion.button>
            ))}
          </div>

          {resolvedTheme === 'romance' && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {DARK_ROMANCE_PINGS.map((ping) => (
                <motion.button
                  key={ping.id}
                  whileTap={{ scale: 0.93 }}
                  type="button"
                  onClick={() => handleSendPing(ping)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#e88d9c]/30 bg-[#3a0f1d]/70 py-2 text-[#fde8ed]"
                >
                  <span className="text-[17px] leading-none">{ping.emoji}</span>
                  <span className="text-[10px] font-medium">{ping.label}</span>
                </motion.button>
              ))}
            </div>
          )}

          {lastPing && (
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[var(--accent)]/15 px-2.5 py-1.5 text-[11px] text-[var(--accent)]">
              <span>
                <strong>{lastPing.from === 'anuj' ? 'Anuj' : 'Anvesha'}</strong> sent {lastPing.kind}
              </span>
              <span className="opacity-70">{formatRelative(lastPing.at)}</span>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {MOODS.map((mood) => {
              const active = myMood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    updatePartnerMood(me, mood);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        {/* Today's Couple Question */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
            Today&apos;s Question
          </div>
          <p className="font-editorial m-0 mb-3 text-[14.5px] italic text-[var(--text-primary)]">
            {dailyPrompt.question}
          </p>

          <div className="mb-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5">
              <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                {me === 'anuj' ? 'Anuj (You)' : 'Anvesha (You)'}
              </div>
              <div className="text-[12px] text-[var(--text-primary)]">{myAnswer || 'Not answered yet'}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5">
              <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">{partnerName}</div>
              <div className="text-[12px] text-[var(--text-primary)]">{partnerAnswer || 'Waiting for reply...'}</div>
            </div>
          </div>

          <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
            <input
              type="text"
              value={dailyDraft}
              onChange={(e) => setDailyDraft(e.target.value)}
              placeholder="Write your answer..."
              className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!dailyDraft.trim()}
              className="h-9 rounded-xl bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
            >
              Save
            </button>
          </form>
        </div>

        {/* Date Bucket List */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Our Date Bucket List
              </h2>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {bucketList.filter((b) => b.done).length}/{bucketList.length} done
            </span>
          </div>

          <div className="space-y-2">
            {bucketList.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    toggleBucketItem(item.id, !item.done);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      item.done
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[2.5]" />
                  </span>
                  <span
                    className={`text-[13px] leading-snug ${
                      item.done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {item.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    deleteBucketItem(item.id);
                  }}
                  aria-label="Delete bucket item"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddBucket} className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              value={newDateText}
              onChange={(e) => setNewDateText(e.target.value)}
              placeholder="Add a date idea together..."
              className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!newDateText.trim()}
              aria-label="Add date idea"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Love Notes Jar */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center gap-1.5">
            <StickyNote className="h-3.5 w-3.5 text-[var(--accent)]" />
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Love Notes Jar
            </h2>
          </div>

          <form onSubmit={handleAddNote} className="mb-3 flex flex-col gap-2">
            <textarea
              rows={2}
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder={`Leave a sweet note from ${me === 'anuj' ? 'Anuj' : 'Anvesha'}...`}
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!newNoteText.trim()}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
            >
              <Heart className="h-3.5 w-3.5 fill-current" />
              <span>Pin Love Note</span>
            </button>
          </form>

          <div className="space-y-2">
            {loveNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-3"
              >
                <p className="font-editorial m-0 text-[13.5px] italic leading-relaxed text-[var(--text-primary)] select-text">
                  “{note.body}”
                </p>
                <div className="mt-2 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                  <span>— {note.author === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      deleteLoveNote(note.id);
                    }}
                    aria-label="Delete note"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
      <CameraCaptureModal
        open={wallpaperCamOpen}
        title="Wallpaper Camera"
        onClose={() => setWallpaperCamOpen(false)}
        onCapture={uploadWallpaperFile}
        haptic={haptic}
      />
    </section>
  );
}
