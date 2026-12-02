import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowsOutSimple,
  Camera,
  CaretLeft,
  CaretRight,
  CircleNotch,
  Heart,
  Rows,
  Sparkle,
  SquaresFour,
  TextT,
  Trash,
  WifiSlash,
  X
} from '@phosphor-icons/react';
import { Camera3D, SparkStar3D } from './Icons3D.jsx';
import { cacheRemoteMedia, getCachedMediaUrl } from '../utils/imageCache.js';
import {
  M3_EMPHASIZED_EASE,
  M3_TOAST_MOTION,
  m3CardProps
} from '../utils/androidMotion.js';
import { getIstDateKey } from '../utils/istTime.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { PinchZoomViewer } from './gestures/PinchZoomViewer.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { SwipeCardDeck } from './gestures/SwipeCardDeck.jsx';
import { Button } from './ui/Button.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import { ConfirmDialog } from './ui/Dialog.jsx';
import { EmptyState } from './ui/EmptyState.jsx';
import { StatusBadge } from './ui/StatusBadge.jsx';

const PortraitCanvas = lazy(() => import('./PortraitCanvas.jsx'));

function formatPhotoDateLabel(photo, todayKey) {
  if (!photo?.isCustom || !photo?.createdAt) return 'Curated Classics';
  const dateKey = getIstDateKey(new Date(photo.createdAt));
  if (dateKey === todayKey) return 'Today';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'long',
      year: 'numeric'
    }).format(new Date(photo.createdAt));
  } catch {
    return 'Memories';
  }
}

function formatPhotoMetaTime(photo) {
  if (!photo?.createdAt) return 'Featured Portrait';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date(photo.createdAt));
  } catch {
    return '';
  }
}

function AlbumPhotoTile({ photo, safeSrc, index = 0, onClick }) {
  const [resolvedSrc, setResolvedSrc] = useState(safeSrc);
  const [loaded, setLoaded] = useState(() => Boolean(photo.img?.complete));

  useEffect(() => {
    let alive = true;
    setResolvedSrc(safeSrc);
    if (!safeSrc) return undefined;
    getCachedMediaUrl(safeSrc).then((cached) => {
      if (!alive) return;
      if (cached) {
        setResolvedSrc(cached);
        setLoaded(true);
      } else if (/^https?:\/\//i.test(safeSrc)) {
        cacheRemoteMedia(safeSrc).catch(() => {});
      }
    });
    return () => {
      alive = false;
    };
  }, [safeSrc]);

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.965 }}
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, delay: Math.min(index, 8) * 0.02, ease: M3_EMPHASIZED_EASE }}
      onClick={onClick}
      className="group relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] md:mb-4 cursor-pointer"
    >
      {!loaded && (
        <SkeletonBlock className="h-48 w-full rounded-none" />
      )}
      <img
        src={resolvedSrc}
        alt={photo.caption || photo.label || 'Our photo'}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`block h-auto w-full object-cover transition-all duration-300 group-hover:scale-[1.02] ${
          loaded ? 'opacity-100' : 'absolute inset-0 h-full opacity-0'
        }`}
      />
      {(photo.caption || photo.uploadedBy !== 'featured') && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3 pt-6 pb-2.5 text-left opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          {photo.caption && (
            <p className="m-0 truncate text-[11.5px] font-medium text-white">
              {photo.caption}
            </p>
          )}
          <span className="text-[10px] text-white/75">
            {photo.uploadedBy === 'anuj' ? 'Anuj' : photo.uploadedBy === 'anvesha' ? 'Anvesha' : 'Memory'}
          </span>
        </div>
      )}
    </motion.button>
  );
}

export default function AlbumView({
  portraits,
  loadingPortraits = false,
  me,
  profiles,
  isOnline = true,
  onRequireInternet,
  onTrackActivity,
  onOpenSettings,
  onSwitchMe,
  onChangeHomeMode,
  istStatus,
  uploading,
  onOpenCamera,
  onPlayPortrait,
  onDeletePhoto,
  onToggleLike,
  haptic
}) {
  const [filter, setFilter] = useState('all');
  const [viewLayout, setViewLayout] = useState('grid'); // 'grid' | 'stack'
  const [lightboxId, setLightboxId] = useState(null);
  const [lightboxMetaVisible, setLightboxMetaVisible] = useState(true);
  const [toast, setToast] = useState('');
  const [heroRenderMode, setHeroRenderMode] = useState('text'); // 'text' | 'emoji'
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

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

  const myProfile = profiles?.[me] || {};
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const anujName = profiles?.anuj?.displayName || 'Anuj';
  const anveshaName = profiles?.anvesha?.displayName || 'Anvesha';
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'anuj', label: anujName },
    { id: 'anvesha', label: anveshaName }
  ];

  // Custom uploads & daily snaps newest-first, followed by built-in curated memories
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

  const photoSections = useMemo(() => {
    const groups = [];
    const seen = new Map();
    filteredPhotos.forEach((photo) => {
      const label = formatPhotoDateLabel(photo, todayIstKey);
      if (!seen.has(label)) {
        const group = { label, items: [] };
        seen.set(label, group);
        groups.push(group);
      }
      seen.get(label).items.push(photo);
    });
    return groups;
  }, [filteredPhotos, todayIstKey]);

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
    const onBack = (e) => {
      e.preventDefault();
      setLightboxId(null);
    };
    window.addEventListener('agnnu:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('agnnu:back', onBack);
    };
  }, [activePhoto, filteredPhotos, lightboxIndex]);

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
      a.download = `agnnu-${photo.id || 'photo'}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      setToast('Saved to downloads');
      setTimeout(() => setToast(''), 2000);
    } catch {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirmDeletePhoto = async () => {
    if (!confirmDeletePhoto) return;
    setDeleteBusy(true);
    try {
      const target = confirmDeletePhoto;
      setConfirmDeletePhoto(null);
      setLightboxId(null);
      await onDeletePhoto(target);
    } finally {
      setDeleteBusy(false);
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
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]">
      {/* Editorial Top Bar */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex min-h-[40px] w-full max-w-6xl items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="font-editorial m-0 truncate text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Memories
            </h1>
            <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              {orderedPhotos.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={uploading}
              onClick={() => {
                haptic?.(8);
                if (!isOnline) {
                  onRequireInternet?.('take or add photos to your shared Album');
                  return;
                }
                onOpenCamera('');
              }}
              aria-label="Camera or add photo"
              className="h-9 rounded-full px-3.5"
            >
              {uploading ? (
                <CircleNotch className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" weight="bold" />
              )}
              <span>{uploading ? 'Saving…' : 'Add photo'}</span>
            </Button>

            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                (onOpenSettings || onSwitchMe)?.();
              }}
              aria-label="Open profile and settings"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] p-0 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95 cursor-pointer sm:w-auto sm:gap-2 sm:py-1 sm:pr-3 sm:pl-1.5"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-7 w-7"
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
            {...M3_TOAST_MOTION}
            className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4.5 py-2 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-[var(--shadow-strong)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Editorial Gallery (Offline Cached Photos + Pull-to-Refresh!) */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 350))}
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+126px)] md:px-6 md:pt-5 md:pb-[128px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {!isOnline && (
          <div className="mx-auto mb-4 flex w-full max-w-2xl items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 shadow-sm">
            <div className="flex min-w-0 items-center gap-2.5">
              <WifiSlash className="h-4 w-4 shrink-0 text-[var(--status-warning)]" />
              <span className="truncate text-[12px] text-[var(--text-muted)]">
                Offline · Viewing cached &amp; curated memories
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                onChangeHomeMode('living');
              }}
              className="shrink-0 rounded-full bg-[var(--accent-tint)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
            >
              Living Portrait
            </button>
          </div>
        )}

        <div className="mx-auto mb-6 w-full max-w-2xl">
          {loadingPortraits && !featuredPortrait ? (
            <SkeletonBlock className="aspect-[4/4.35] max-h-[430px] w-full rounded-[26px] border border-[var(--border-subtle)] md:min-h-[370px]" />
          ) : featuredPortrait ? (
            <motion.div
              {...m3CardProps(0)}
              className="relative aspect-[4/4.35] max-h-[430px] w-full overflow-hidden rounded-[26px] border border-[var(--border-strong)] bg-[#0E0A0C] shadow-[var(--shadow-strong)] md:aspect-[4/3.6]"
            >
              {!featuredPortrait.img && sanitizeImageUrl(featuredPortrait.src) && (
                <img
                  src={sanitizeImageUrl(featuredPortrait.src)}
                  alt={featuredPortrait.label || 'Picture of the day'}
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
              )}
              <Suspense fallback={null}>
                <PortraitCanvas
                  contained
                  portraits={portraits}
                  currentIndex={featuredIndex}
                  motion="breathe"
                  renderMode={heroRenderMode}
                  autoMorph={false}
                />
              </Suspense>

              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent p-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161316]/85 px-3 py-1 text-[11px] font-semibold text-[#F6F1EE] backdrop-blur-md">
                  <SparkStar3D className="h-4 w-4" />
                  <span>Picture of the day</span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    onPlayPortrait?.(featuredPortrait.id);
                  }}
                  aria-label="Open full-screen living portrait"
                  className="pointer-events-auto inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-white/20 bg-[#161316]/85 text-[#F6F1EE] backdrop-blur-md active:scale-95 cursor-pointer"
                >
                  <ArrowsOutSimple className="h-4 w-4" />
                </button>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5">
                <span className="truncate text-[11.5px] font-medium text-white/90">
                  {heroRenderMode === 'emoji' ? 'Made of hearts' : 'Made of “i love you”'}
                </span>

                <div
                  className="pointer-events-auto inline-flex rounded-full border border-white/20 bg-[#161316]/90 p-0.5 backdrop-blur-md"
                  role="group"
                  aria-label="Picture of the day style"
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setHeroRenderMode('text');
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      heroRenderMode === 'text' ? 'bg-[#D98A99] text-[#180D11]' : 'text-white/80'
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
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      heroRenderMode === 'emoji' ? 'bg-[#D98A99] text-[#180D11]' : 'text-white/80'
                    }`}
                  >
                    <Heart className="h-3 w-3" weight="fill" />
                    <span>Emojis</span>
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </div>

        {/* All Memories Header + Layout Switcher + Filter Chips */}
        <div className="app-card relative overflow-hidden mx-auto mb-4 w-full max-w-6xl p-3.5">
          <CardArtwork src="/us-cards/bucket.webp" opacity={0.18} />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <SparkStar3D className="h-7 w-7 shrink-0" />
              <h2 className="font-editorial m-0 text-[19px] font-medium italic text-[var(--text-primary)]">
                Timeline
              </h2>
              <StatusBadge tone="muted">{filteredPhotos.length}</StatusBadge>
              <div className="ml-1 inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5" role="group" aria-label="Gallery layout">
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(5);
                    setViewLayout('grid');
                  }}
                  aria-label="Grid layout"
                  className={`inline-flex h-6.5 w-7 items-center justify-center rounded-full text-[11px] transition-colors cursor-pointer ${
                    viewLayout === 'grid' ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <SquaresFour className="h-3.5 w-3.5" weight={viewLayout === 'grid' ? 'fill' : 'regular'} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(5);
                    setViewLayout('stack');
                  }}
                  aria-label="Interactive swipe stack"
                  className={`inline-flex h-6.5 w-7 items-center justify-center rounded-full text-[11px] transition-colors cursor-pointer ${
                    viewLayout === 'stack' ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Rows className="h-3.5 w-3.5" weight={viewLayout === 'stack' ? 'fill' : 'regular'} />
                </button>
              </div>
            </div>

            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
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
                    className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] transition-colors cursor-pointer ${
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
          <div className="mx-auto max-w-md">
            <EmptyState
              icon={<Camera3D className="h-9 w-9" active />}
              title="No memories in this filter"
              description="Tap Add photo above — daily check-in photos also save here automatically."
              actionLabel="Add a photo"
              onAction={() => {
                if (!isOnline) {
                  onRequireInternet?.('take or add photos to your shared Album');
                  return;
                }
                onOpenCamera('');
              }}
            />
          </div>
        ) : viewLayout === 'stack' ? (
          <div className="py-2">
            <SwipeCardDeck
              items={filteredPhotos}
              onFavorite={(photo) => {
                if (!photo.liked) onToggleLike?.(photo);
                setToast('Marked favorite ❤️');
                setTimeout(() => setToast(''), 1800);
              }}
              onOpenPhoto={(photo) => {
                haptic?.(6);
                setLightboxMetaVisible(true);
                setLightboxId(photo.id);
              }}
            />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-6xl space-y-6">
            {photoSections.map((group, gIdx) => (
              <div key={group.label}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="type-label text-[var(--text-muted)]">{group.label}</span>
                  <span className="h-px flex-1 ml-3 bg-[var(--border-subtle)]" />
                </div>
                <div className="columns-2 gap-3 sm:columns-3 md:gap-4 lg:columns-4">
                  {gIdx === 0 && uploading && (
                    <SkeletonBlock className="mb-3 h-52 w-full break-inside-avoid rounded-[20px] border border-[var(--border-subtle)] md:mb-4" />
                  )}
                  {group.items.map((photo, idx) => {
                    const safeSrc = sanitizeImageUrl(photo.src);
                    if (!safeSrc) return null;

                    return (
                      <AlbumPhotoTile
                        key={photo.id}
                        photo={photo}
                        safeSrc={safeSrc}
                        index={idx}
                        onClick={() => {
                          haptic?.(6);
                          setLightboxMetaVisible(true);
                          onTrackActivity?.('viewed_album_photo', 'viewed an Album photo 🖼️');
                          setLightboxId(photo.id);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </PullToRefresh>

      {/* Editorial Pinch-to-Zoom & Swipe-to-Dismiss Lightbox */}
      <AnimatePresence>
        {activePhoto && sanitizeImageUrl(activePhoto.src) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-[#0D0B0D]/96 text-[#F6F1EE]"
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 pb-2 transition-opacity duration-200 ${
                lightboxMetaVisible ? 'opacity-100' : 'opacity-20'
              }`}
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }}
            >
              <div className="min-w-0">
                <div className="font-editorial truncate text-[17px] italic text-[#F6F1EE]">
                  {activePhoto.caption || activePhoto.label || 'Saved Memory'}
                </div>
                <div className="text-[11px] text-[#A69CA0]">
                  {activePhoto.uploadedBy === 'anuj'
                    ? `Captured by ${anujName}`
                    : activePhoto.uploadedBy === 'anvesha'
                      ? `Captured by ${anveshaName}`
                      : 'Curated Collection'}
                  {activePhoto.createdAt ? ` · ${formatPhotoMetaTime(activePhoto)}` : ''}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLightboxId(null)}
                aria-label="Close photo"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white cursor-pointer"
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
                  className="hidden md:inline-flex absolute left-5 z-20 h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
                >
                  <CaretLeft className="h-5 w-5" />
                </button>
              )}

              <PinchZoomViewer
                src={sanitizeImageUrl(activePhoto.src)}
                alt={activePhoto.caption || activePhoto.label || 'Our photo'}
                itemKey={activePhoto.id}
                onDismiss={() => setLightboxId(null)}
                onNext={() => {
                  if (filteredPhotos.length > 1) {
                    const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                    setLightboxId(next.id);
                  }
                }}
                onPrev={() => {
                  if (filteredPhotos.length > 1) {
                    const prev = filteredPhotos[(lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length];
                    setLightboxId(prev.id);
                  }
                }}
                onDoubleTapAction={() => {
                  if (!activePhoto.liked) onToggleLike?.(activePhoto);
                }}
                onLongPressAction={() => setLightboxMetaVisible((v) => !v)}
              />

              {filteredPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                    setLightboxId(next.id);
                  }}
                  aria-label="Next photo"
                  className="hidden md:inline-flex absolute right-5 z-20 h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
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
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#D98A99] px-4 text-[12px] font-semibold text-[#180D11] cursor-pointer"
              >
                <Sparkle className="h-4 w-4" weight="fill" />
                <span>Living Portrait</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadPhoto(activePhoto)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 text-[12px] font-semibold cursor-pointer"
              >
                <DownloadSimple className="h-4 w-4" />
                <span>Save</span>
              </button>

              {activePhoto.isCustom && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isOnline) {
                      onRequireInternet?.('delete synced photos from your cloud Album');
                      return;
                    }
                    setConfirmDeletePhoto(activePhoto);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/20 px-4 text-[12px] font-semibold text-red-200 cursor-pointer"
                >
                  <Trash className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Memory Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmDeletePhoto)}
        title="Delete memory?"
        description="This photo will be removed from both partners' shared album."
        confirmLabel="Delete"
        cancelLabel="Keep"
        busy={deleteBusy}
        onConfirm={handleConfirmDeletePhoto}
        onCancel={() => setConfirmDeletePhoto(null)}
      />
    </section>
  );
}
