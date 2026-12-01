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
      className="group relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-transform active:scale-[0.985] md:mb-4"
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
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+74px)] md:pb-[92px]">
      {/* Solid Flagship Top Navbar */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="font-editorial m-0 text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Album
            </h1>
            <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)] active:scale-95 disabled:opacity-50"
            >
              <Camera className="h-4.5 w-4.5" weight="duotone" />
            </button>

            <label
              title="Upload photos"
              aria-label="Upload photos"
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95 ${
                uploading ? 'pointer-events-none opacity-65' : ''
              }`}
            >
              {uploading ? (
                <CircleNotch className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Images className="h-4 w-4" weight="bold" />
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
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 text-[12px] font-semibold text-[var(--text-primary)] active:scale-95"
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
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] py-0.5 pr-2.5 pl-1 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-6 w-6"
                textSize="text-[10px]"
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
            className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4.5 py-2 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Home Feed: Featured Picture of the Day + Quick Hub + Masonry Gallery */}
      <div
        className="flex-1 overflow-y-auto px-3.5 py-4 md:px-6 md:py-5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto mb-5 grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-[1.08fr_1fr] md:items-stretch">
          {/* Featured Picture of the Day in Living "i love you" Text & Emojis */}
          {loadingPortraits && !featuredPortrait ? (
            <SkeletonBlock className="aspect-[4/4.35] max-h-[430px] w-full rounded-[26px] border border-[var(--border-subtle)] md:min-h-[370px]" />
          ) : featuredPortrait ? (
            <div className="relative aspect-[4/4.35] max-h-[430px] w-full overflow-hidden rounded-[26px] border border-[var(--border-strong)] bg-[#080305] shadow-[var(--shadow-strong)] md:aspect-auto md:h-auto md:max-h-none md:min-h-[370px]">
              <PortraitCanvas
                contained
                portraits={portraits}
                currentIndex={featuredIndex}
                motion="breathe"
                renderMode={heroRenderMode}
                autoMorph={false}
              />

              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent p-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1 text-[11px] font-semibold text-white">
                  <Sparkle className="h-3.5 w-3.5 text-[#eab6aa]" weight="fill" />
                  <span>Picture of the day</span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    onPlayPortrait?.(featuredPortrait.id);
                  }}
                  aria-label="Open full-screen living portrait"
                  className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white active:scale-95"
                >
                  <ArrowsOutSimple className="h-4 w-4" />
                </button>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5">
                <span className="truncate text-[11.5px] font-medium text-white/90">
                  {heroRenderMode === 'emoji' ? 'Made of hearts ❤️' : 'Made of “i love you”'}
                </span>

                <div
                  className="pointer-events-auto inline-flex rounded-full border border-white/20 bg-black/80 p-0.5"
                  role="group"
                  aria-label="Picture of the day style"
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setHeroRenderMode('text');
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                      heroRenderMode === 'text' ? 'bg-white text-[#0b0b0e]' : 'text-white/80'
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
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                      heroRenderMode === 'emoji' ? 'bg-white text-[#0b0b0e]' : 'text-white/80'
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
          <div className="app-card-strong flex flex-col justify-between gap-3.5 p-4.5 md:p-5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  <AvatarChip
                    src={partnerProfile.avatarUrl}
                    name={partnerDisplayName}
                    size="h-10 w-10"
                    textSize="text-[14px]"
                    isPartner={partnerKey === 'anvesha'}
                  />
                  {partnerOnline && (
                    <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-card-strong)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                    {partnerDisplayName} · {partnerMood}
                  </div>
                  <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                    {partnerTyping ? (
                      <span className="font-semibold text-emerald-500">Typing…</span>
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
                  className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" weight="fill" />
                  <span>{currentSlot === 'morning' ? 'Morning snap' : 'Evening snap'}</span>
                </button>
              )}
            </div>

            {/* Quick Messages & Pings */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-muted)]">
                <PaperPlaneTilt className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                <span>Quick message &amp; pings</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {istStatus?.greeting && (
                  <button
                    type="button"
                    onClick={() => handleQuickSendMsg(istStatus.greeting.title, istStatus.greeting.quickMsg)}
                    className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
                  >
                    {istStatus.greeting.title}
                  </button>
                )}
                {PINGS.map((ping) => (
                  <button
                    key={ping.id}
                    type="button"
                    onClick={() => handleQuickSendMsg(ping.label, `${ping.label} ${ping.emoji}`)}
                    className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
                  >
                    {ping.emoji} {ping.label}
                  </button>
                ))}
                {QUICK_NOTES.slice(0, 4).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleQuickSendMsg(item.label, item.text)}
                    className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* One-Click Alarm Panel */}
            <div className="app-well p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-primary)]">
                  <Alarm className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                  <span>One-click alarm</span>
                </div>
                <div
                  className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5"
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
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] transition-colors ${
                          active
                            ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                            : 'font-medium text-[var(--text-muted)]'
                        }`}
                      >
                        <ModeIcon className="h-3 w-3" weight={active ? 'fill' : 'regular'} />
                        <span>{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {ALARM_QUICK_MSGS.slice(0, 4).map((msg) => (
                  <button
                    key={msg}
                    type="button"
                    onClick={() => handleQuickAlarm(msg)}
                    className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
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
                className="flex items-center gap-2"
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
                  className="h-9.5 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                />
                <button
                  type="submit"
                  className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] active:scale-95"
                >
                  <Alarm className="h-3.5 w-3.5" weight="fill" />
                  <span>Buzz</span>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* All Album Photos Section Header + Filter Chips */}
        <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 className="font-editorial m-0 text-[18px] font-medium italic text-[var(--text-primary)]">
              All album photos
            </h2>
            <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              {filteredPhotos.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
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
                  className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] transition-colors ${
                    active
                      ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] font-medium text-[var(--text-muted)]'
                  }`}
                >
                  {item.label} · {counts[item.id] ?? 0}
                </button>
              );
            })}
          </div>
        </div>

        {loadingPortraits && filteredPhotos.length === 0 ? (
          <div className="mx-auto w-full max-w-6xl columns-2 gap-3 sm:columns-3 md:gap-4 lg:columns-4">
            {['h-44', 'h-56', 'h-48', 'h-60', 'h-40', 'h-52'].map((hClass, idx) => (
              <SkeletonBlock
                key={idx}
                className={`mb-3 w-full break-inside-avoid rounded-[20px] border border-[var(--border-subtle)] md:mb-4 ${hClass}`}
              />
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="app-card mx-auto flex max-w-md flex-col items-center justify-center border-dashed px-6 py-12 text-center">
            <ImageIcon className="mb-3 h-10 w-10 text-[var(--accent)] opacity-80" />
            <p className="font-editorial m-0 text-[18px] italic text-[var(--text-primary)]">
              No photos here yet
            </p>
            <p className="m-0 mt-1 text-[12.5px] text-[var(--text-muted)]">
              Tap Camera or Add above — daily photos also save here automatically.
            </p>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-6xl columns-2 gap-3 sm:columns-3 md:gap-4 lg:columns-4">
            {uploading && (
              <SkeletonBlock className="mb-3 h-52 w-full break-inside-avoid rounded-[20px] border border-[var(--border-subtle)] md:mb-4" />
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
