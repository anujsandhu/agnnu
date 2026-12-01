import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Alarm,
  ArrowsOutSimple,
  Camera,
  CaretLeft,
  CaretRight,
  CircleNotch,
  DownloadSimple,
  Heart,
  Image as ImageIcon,
  Images,
  Panorama,
  PaperPlaneTilt,
  Sparkle,
  SpeakerHigh,
  TextT,
  Trash,
  Vibrate,
  X
} from '@phosphor-icons/react';
import {
  ALARM_MODE_META,
  ALARM_QUICK_MSGS,
  getSavedAlarmMode,
  PINGS,
  QUICK_NOTES,
  saveAlarmMode
} from '../data/quickActions.js';
import { sendCoupleAlarm, sendCouplePing } from '../services/firestore.js';
import { primeAlarmAudio } from '../utils/alarmAudio.js';
import { getIstDateKey } from '../utils/istTime.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import { isTypingFresh, useTypingReporter } from '../utils/typingIndicator.js';
import AvatarChip from './AvatarChip.jsx';
import PortraitCanvas from './PortraitCanvas.jsx';
import { SkeletonBlock } from './Skeletons.jsx';

const MODE_ICON = {
  both: Alarm,
  vibrate: Vibrate,
  ring: SpeakerHigh
};

function AlbumPhotoTile({ photo, safeSrc, onClick }) {
  const [loaded, setLoaded] = useState(() => Boolean(photo.img?.complete));

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative mb-2.5 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm transition-transform active:scale-[0.985] md:mb-3.5"
    >
      {!loaded && (
        <SkeletonBlock className="h-48 w-full rounded-none" />
      )}
      <img
        src={safeSrc}
        alt={photo.label || 'Our photo'}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`block h-auto w-full object-cover transition-all duration-300 group-hover:scale-[1.02] ${
          loaded ? 'opacity-100' : 'absolute inset-0 h-full opacity-0'
        }`}
      />
    </button>
  );
}

export default function AlbumView({
  portraits,
  loadingPortraits = false,
  me,
  profiles,
  coupleState,
  onOpenSettings,
  onSwitchMe,
  onChangeHomeMode,
  istStatus,
  liveDistanceText,
  myCurrentSlotMissing,
  currentSlot,
  onOpenDaily,
  uploading,
  onUploadFiles,
  onOpenCamera,
  onPlayPortrait,
  onSetWallpaper,
  onDeletePhoto,
  haptic
}) {
  const [filter, setFilter] = useState('all');
  const [lightboxId, setLightboxId] = useState(null);
  const [toast, setToast] = useState('');
  const [alarmMode, setAlarmMode] = useState(getSavedAlarmMode);
  const [alarmDraft, setAlarmDraft] = useState('');
  const [heroRenderMode, setHeroRenderMode] = useState('text'); // 'text' | 'emoji'

  const todayIstKey = getIstDateKey();
  const featuredIndex = useMemo(() => {
    if (!portraits.length) return 0;
    const todaysUpload = portraits.findIndex(
      (p) => p.isCustom && p.createdAt && getIstDateKey(new Date(p.createdAt)) === todayIstKey
    );
    if (todaysUpload >= 0) return todaysUpload;
    return Math.abs(istStatus?.days || 0) % portraits.length;
  }, [portraits, todayIstKey, istStatus?.days]);
  const featuredPortrait = portraits[featuredIndex] || null;

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = profiles?.[me] || {};
  const partnerProfile = profiles?.[partnerKey] || {};
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerDisplayName = partnerProfile.displayName || (partnerKey === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerOnline =
    Boolean(coupleState?.presence?.[partnerKey]?.online) &&
    Date.now() - (coupleState?.presence?.[partnerKey]?.lastSeenAt || 0) < 90_000;
  const partnerTyping = isTypingFresh(coupleState?.typing?.[partnerKey]);
  const { notifyTyping, stopTyping } = useTypingReporter(me, 'alarm');
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const anujName = profiles?.anuj?.displayName || 'Anuj';
  const anveshaName = profiles?.anvesha?.displayName || 'Anvesha';
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'anuj', label: anujName },
    { id: 'anvesha', label: anveshaName }
  ];

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const handleQuickSendMsg = async (label, text) => {
    haptic?.(10);
    showToast(`Sent to ${partnerDisplayName}`);
    await sendCouplePing(me, text || label);
  };

  const handleSelectAlarmMode = (mode) => {
    haptic?.(6);
    primeAlarmAudio();
    setAlarmMode(mode);
    saveAlarmMode(mode);
  };

  const handleQuickAlarm = async (messageText) => {
    const clean = (messageText ?? alarmDraft).trim() || 'Check your phone!';
    primeAlarmAudio();
    haptic?.(16);
    if (!messageText) setAlarmDraft('');
    const modeText = alarmMode === 'both' ? 'Vibrate + Ring' : alarmMode === 'vibrate' ? 'Vibrate' : 'Ring';
    showToast(`Alarm sent (${modeText})`);
    await sendCoupleAlarm({
      from: me,
      fromName: myDisplayName,
      message: clean,
      mode: alarmMode
    });
  };

  // Custom uploads & daily snaps newest-first, followed by built-in memories
  const orderedPhotos = useMemo(() => {
    const customs = portraits
      .filter((p) => p.isCustom)
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const builtIns = portraits.filter((p) => !p.isCustom);
    return [...customs, ...builtIns];
  }, [portraits]);

  const filteredPhotos = useMemo(() => {
    if (filter === 'all') return orderedPhotos;
    return orderedPhotos.filter((p) => p.uploadedBy === filter);
  }, [orderedPhotos, filter]);

  const lightboxIndex = useMemo(
    () => filteredPhotos.findIndex((p) => p.id === lightboxId),
    [filteredPhotos, lightboxId]
  );
  const activePhoto = lightboxIndex >= 0 ? filteredPhotos[lightboxIndex] : null;

  useEffect(() => {
    if (!activePhoto) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxId(null);
      } else if (e.key === 'ArrowRight' && filteredPhotos.length > 1) {
        const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
        setLightboxId(next.id);
      } else if (e.key === 'ArrowLeft' && filteredPhotos.length > 1) {
        const prev = filteredPhotos[(lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length];
        setLightboxId(prev.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhoto, filteredPhotos, lightboxIndex]);

  const handleGalleryPick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    await onUploadFiles(files);
    showToast(`Added ${files.length} photo${files.length > 1 ? 's' : ''}`);
  };

  const handleDownloadPhoto = async (photo) => {
    const safeUrl = sanitizeImageUrl(photo.src);
    if (!safeUrl) return;
    haptic?.(8);
    try {
      const res = await fetch(safeUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `anvesha-${photo.id || 'photo'}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    } catch {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const counts = useMemo(
    () => ({
      all: orderedPhotos.length,
      anuj: orderedPhotos.filter((p) => p.uploadedBy === 'anuj').length,
      anvesha: orderedPhotos.filter((p) => p.uploadedBy === 'anvesha').length
    }),
    [orderedPhotos]
  );

  return (
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]">
      {/* Minimal Single-Row Top Navbar */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-3.5 pb-2.5 backdrop-blur-xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="font-editorial m-0 text-[20px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Album
            </h1>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {orderedPhotos.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                haptic?.(8);
                onOpenCamera('');
              }}
              title="Click photo inside app"
              aria-label="Click photo with camera"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)] active:scale-95 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" weight="duotone" />
            </button>

            <label
              title="Upload photos"
              aria-label="Upload photos"
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95 ${
                uploading ? 'pointer-events-none opacity-65' : ''
              }`}
            >
              {uploading ? (
                <CircleNotch className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Images className="h-3.5 w-3.5" weight="bold" />
              )}
              <span>{uploading ? 'Saving…' : 'Add'}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                disabled={uploading}
                onChange={handleGalleryPick}
              />
            </label>

            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                onChangeHomeMode('living');
              }}
              title="Switch to Living Portrait"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
            >
              <Sparkle className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
              <span className="hidden sm:inline">Living</span>
            </button>

            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                (onOpenSettings || onSwitchMe)?.();
              }}
              aria-label="Open profile and settings"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] py-0.5 pr-2.5 pl-1 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-5 w-5"
                textSize="text-[9.5px]"
                isPartner={me === 'anvesha'}
              />
              <span className="hidden sm:inline">{myDisplayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Home Feed: Featured Picture of the Day + Quick Hub + Pinterest Gallery */}
      <div
        className="flex-1 overflow-y-auto px-3 py-3 md:px-6 md:py-5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto mb-3.5 grid w-full max-w-6xl grid-cols-1 gap-3.5 md:grid-cols-[1.1fr_1fr] md:items-stretch">
          {/* Featured Picture of the Day in Living "i love you" Text & Emojis */}
          {loadingPortraits && !featuredPortrait ? (
            <SkeletonBlock className="aspect-[4/4.35] max-h-[420px] w-full rounded-3xl border border-[var(--border-subtle)] md:min-h-[360px]" />
          ) : featuredPortrait ? (
            <div className="relative aspect-[4/4.35] max-h-[420px] w-full overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[#080305] shadow-[0_12px_32px_rgba(0,0,0,0.22)] md:aspect-auto md:h-auto md:max-h-none md:min-h-[360px]">
              <PortraitCanvas
                contained
                portraits={portraits}
                currentIndex={featuredIndex}
                motion="breathe"
                renderMode={heroRenderMode}
                autoMorph={false}
              />

              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent p-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[10.5px] font-medium text-white/95 backdrop-blur-md">
                  <Sparkle className="h-3 w-3 text-[#eab6aa]" weight="fill" />
                  <span>Picture of the day</span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    onPlayPortrait?.(featuredPortrait.id);
                  }}
                  aria-label="Open full-screen living portrait"
                  className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white/90 backdrop-blur-md active:scale-95"
                >
                  <ArrowsOutSimple className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3">
                <span className="truncate text-[11px] font-medium text-white/85">
                  {heroRenderMode === 'emoji' ? 'Made of hearts ❤️' : 'Made of “i love you”'}
                </span>

                <div
                  className="pointer-events-auto inline-flex rounded-full border border-white/20 bg-black/55 p-0.5 backdrop-blur-md"
                  role="group"
                  aria-label="Picture of the day style"
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setHeroRenderMode('text');
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      heroRenderMode === 'text' ? 'bg-white text-[#0b0b0e]' : 'text-white/75'
                    }`}
                  >
                    <TextT className="h-3 w-3" weight="bold" />
                    <span>i love you</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setHeroRenderMode('emoji');
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      heroRenderMode === 'emoji' ? 'bg-white text-[#0b0b0e]' : 'text-white/75'
                    }`}
                  >
                    <Heart className="h-3 w-3 text-rose-500" weight="fill" />
                    <span>Emojis</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Quick Hub: Partner Status, Quick Messages & One-Click Alarm */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-3 shadow-[0_8px_24px_rgba(0,0,0,0.08)] md:p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="relative shrink-0">
                  <AvatarChip
                    src={partnerProfile.avatarUrl}
                    name={partnerDisplayName}
                    size="h-7 w-7"
                    textSize="text-[11px]"
                    isPartner={partnerKey === 'anvesha'}
                  />
                  {partnerOnline && (
                    <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-card-strong)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                    {partnerDisplayName} · {partnerMood}
                  </div>
                  <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                    {partnerTyping ? (
                      <span className="font-medium text-emerald-500">Typing…</span>
                    ) : partnerOnline ? (
                      'Online now'
                    ) : (
                      istStatus?.greeting?.title || 'Thinking of you'
                    )}
                    {liveDistanceText ? ` · ${liveDistanceText}` : ''}
                  </div>
                </div>
              </div>

              {myCurrentSlotMissing && onOpenDaily && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    onOpenDaily();
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 text-[10.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
                >
                  <Camera className="h-3 w-3" weight="fill" />
                  <span>{currentSlot === 'morning' ? 'Morning snap' : 'Evening snap'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {/* Quick Messages & Pings */}
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                  <PaperPlaneTilt className="h-3 w-3 text-[var(--accent)]" weight="fill" />
                  <span>Quick message &amp; pings</span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                  {istStatus?.greeting && (
                    <button
                      type="button"
                      onClick={() => handleQuickSendMsg(istStatus.greeting.title, istStatus.greeting.quickMsg)}
                      className="shrink-0 rounded-full bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-ink)] active:scale-95"
                    >
                      {istStatus.greeting.title}
                    </button>
                  )}
                  {PINGS.map((ping) => (
                    <button
                      key={ping.id}
                      type="button"
                      onClick={() => handleQuickSendMsg(ping.label, `${ping.label} ${ping.emoji}`)}
                      className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] active:scale-95"
                    >
                      {ping.emoji} {ping.label}
                    </button>
                  ))}
                  {QUICK_NOTES.slice(0, 4).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleQuickSendMsg(item.label, item.text)}
                      className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] active:scale-95"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* One-Click Alarm with Mode Picker */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                    <Alarm className="h-3 w-3 text-[var(--accent)]" weight="fill" />
                    <span>One-click alarm</span>
                  </div>
                  <div
                    className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] p-0.5"
                    role="group"
                    aria-label="Home alarm mode"
                  >
                    {ALARM_MODE_META.map((opt) => {
                      const active = alarmMode === opt.id;
                      const ModeIcon = MODE_ICON[opt.id];
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectAlarmMode(opt.id)}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <ModeIcon className="h-2.5 w-2.5" weight={active ? 'fill' : 'regular'} />
                          <span>{opt.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                  {ALARM_QUICK_MSGS.slice(0, 4).map((msg) => (
                    <button
                      key={msg}
                      type="button"
                      onClick={() => handleQuickAlarm(msg)}
                      className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] active:scale-95"
                    >
                      {msg}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    stopTyping();
                    handleQuickAlarm();
                  }}
                  className="mt-1.5 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={alarmDraft}
                    onChange={(e) => {
                      setAlarmDraft(e.target.value);
                      if (e.target.value.trim()) notifyTyping();
                      else stopTyping();
                    }}
                    onBlur={stopTyping}
                    placeholder={`Buzz ${partnerDisplayName}…`}
                    className="h-8 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[11.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--accent-ink)] active:scale-95"
                  >
                    <Alarm className="h-3.5 w-3.5" weight="fill" />
                    <span>Buzz</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>

        {/* All Album Photos Section Header + Filter Chips */}
        <div className="mx-auto mb-2.5 flex w-full max-w-6xl items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="font-editorial m-0 text-[16px] font-medium italic text-[var(--text-primary)]">
              All album photos
            </h2>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {filteredPhotos.length}
            </span>
          </div>
        </div>

        <div className="mx-auto mb-3 flex w-full max-w-6xl items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {filters.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  haptic?.(5);
                  setFilter(item.id);
                }}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)]'
                }`}
              >
                {item.label} · {counts[item.id] ?? 0}
              </button>
            );
          })}
        </div>

        {loadingPortraits && filteredPhotos.length === 0 ? (
          <div className="mx-auto w-full max-w-6xl columns-2 gap-2.5 sm:columns-3 md:gap-3.5 lg:columns-4">
            {['h-44', 'h-56', 'h-48', 'h-60', 'h-40', 'h-52'].map((hClass, idx) => (
              <SkeletonBlock
                key={idx}
                className={`mb-2.5 w-full break-inside-avoid rounded-2xl border border-[var(--border-subtle)] md:mb-3.5 ${hClass}`}
              />
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-12 text-center">
            <ImageIcon className="mb-3 h-10 w-10 text-[var(--accent)] opacity-80" />
            <p className="font-editorial m-0 text-[18px] italic text-[var(--text-primary)]">
              No photos here yet
            </p>
            <p className="m-0 mt-1 text-[12px] text-[var(--text-muted)]">
              Tap Camera or Add above — daily photos also save here automatically.
            </p>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-6xl columns-2 gap-2.5 sm:columns-3 md:gap-3.5 lg:columns-4">
            {uploading && (
              <SkeletonBlock className="mb-2.5 h-52 w-full break-inside-avoid rounded-2xl border border-[var(--border-subtle)] md:mb-3.5" />
            )}
            {filteredPhotos.map((photo) => {
              const safeSrc = sanitizeImageUrl(photo.src);
              if (!safeSrc) return null;

              return (
                <AlbumPhotoTile
                  key={photo.id}
                  photo={photo}
                  safeSrc={safeSrc}
                  onClick={() => {
                    haptic?.(6);
                    setLightboxId(photo.id);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Clean Full-Screen Photo Lightbox */}
      <AnimatePresence>
        {activePhoto && sanitizeImageUrl(activePhoto.src) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
          >
            <div
              className="flex items-center justify-end px-4 pb-2"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }}
            >
              <button
                type="button"
                onClick={() => setLightboxId(null)}
                aria-label="Close photo"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 md:px-14">
              {filteredPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const prev = filteredPhotos[(lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length];
                    setLightboxId(prev.id);
                  }}
                  aria-label="Previous photo"
                  className="absolute left-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white md:left-5"
                >
                  <CaretLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={sanitizeImageUrl(activePhoto.src)}
                alt={activePhoto.label || 'Our photo'}
                className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
              />

              {filteredPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                    setLightboxId(next.id);
                  }}
                  aria-label="Next photo"
                  className="absolute right-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white md:right-5"
                >
                  <CaretRight className="h-5 w-5" />
                </button>
              )}
            </div>

            <div
              className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-center gap-2 px-4 pt-3"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 18px)' }}
            >
              <button
                type="button"
                onClick={() => {
                  const id = activePhoto.id;
                  setLightboxId(null);
                  onPlayPortrait(id);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#eab6aa] px-3.5 text-[12px] font-semibold text-[#0b0b0e]"
              >
                <Sparkle className="h-4 w-4" weight="fill" />
                <span>Living Portrait</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await onSetWallpaper(activePhoto.src);
                  showToast("Wallpaper updated on this device");
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[12px] font-semibold"
              >
                <Panorama className="h-4 w-4" />
                <span>Set Wallpaper</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadPhoto(activePhoto)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[12px] font-semibold"
              >
                <DownloadSimple className="h-4 w-4" />
                <span>Save</span>
              </button>

              {activePhoto.isCustom && (
                <button
                  type="button"
                  onClick={async () => {
                    const target = activePhoto;
                    setLightboxId(null);
                    await onDeletePhoto(target);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/20 px-3.5 text-[12px] font-semibold text-red-200"
                >
                  <Trash className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
