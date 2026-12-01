import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  CaretLeft,
  CaretRight,
  CircleNotch,
  DownloadSimple,
  Heart,
  Image as ImageIcon,
  Images,
  LockSimple,
  Panorama,
  Sparkle,
  Trash,
  X
} from '@phosphor-icons/react';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'anuj', label: 'Anuj' },
  { id: 'anvesha', label: 'Anvesha' },
  { id: 'liked', label: 'Favorites' }
];

function formatAlbumDate(ts) {
  if (!ts) return 'Featured';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export default function AlbumView({
  portraits,
  me,
  onSwitchMe,
  homeMode,
  onChangeHomeMode,
  istStatus,
  liveDistanceText,
  uploading,
  onUploadFiles,
  onOpenCamera,
  onPlayPortrait,
  onToggleLike,
  onSetWallpaper,
  onDeletePhoto,
  onLock,
  haptic
}) {
  const [filter, setFilter] = useState('all');
  const [captionDraft, setCaptionDraft] = useState('');
  const [lightboxId, setLightboxId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  // Custom uploads newest-first, followed by built-in memories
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
    if (filter === 'liked') return orderedPhotos.filter((p) => p.liked);
    return orderedPhotos.filter((p) => p.uploadedBy === filter);
  }, [orderedPhotos, filter]);

  const lightboxIndex = useMemo(
    () => filteredPhotos.findIndex((p) => p.id === lightboxId),
    [filteredPhotos, lightboxId]
  );
  const activePhoto = lightboxIndex >= 0 ? filteredPhotos[lightboxIndex] : null;

  // Laptop keyboard navigation inside lightbox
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
    const caption = captionDraft.trim();
    setCaptionDraft('');
    await onUploadFiles(files, caption);
    showToast(`Added ${files.length} photo${files.length > 1 ? 's' : ''} to Our Album ✨`);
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
      a.download = `${(photo.caption || photo.label || 'anvesha-memory').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    } catch {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const counts = useMemo(() => ({
    all: orderedPhotos.length,
    anuj: orderedPhotos.filter((p) => p.uploadedBy === 'anuj').length,
    anvesha: orderedPhotos.filter((p) => p.uploadedBy === 'anvesha').length,
    liked: orderedPhotos.filter((p) => p.liked).length
  }), [orderedPhotos]);

  return (
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]">
      {/* Home Header */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-3.5 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-editorial m-0 truncate text-[19px] font-medium italic text-[var(--text-primary)]">
                  Our Album
                </h1>
                <span className="font-mono-num rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                  {liveDistanceText ? `${istStatus.dayLabel} · ${liveDistanceText}` : istStatus.dayLabel}
                </span>
              </div>
              <p className="m-0 mt-0.5 text-[11px] text-[var(--text-muted)]">
                Anuj &amp; Anvesha&apos;s shared memories · {orderedPhotos.length} photos
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Album / Living Portrait Home Mode Toggle */}
              <div
                className="grid grid-cols-2 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] p-0.5"
                role="group"
                aria-label="Home screen mode"
              >
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onChangeHomeMode('album');
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    homeMode === 'album'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" />
                  <span>Album</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onChangeHomeMode('living');
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    homeMode === 'living'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Sparkle className="h-3.5 w-3.5" weight={homeMode === 'living' ? 'fill' : 'regular'} />
                  <span>Living</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onLock}
                aria-label="Lock app"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]"
              >
                <LockSimple className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Partner Upload Bar + Quick Filter Chips */}
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  haptic?.(6);
                  onSwitchMe();
                }}
                className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-2 text-[11.5px] font-medium text-[var(--text-primary)]"
              >
                Uploading as:{' '}
                <strong className="text-[var(--accent)]">{me === 'anuj' ? 'Anuj' : 'Anvesha'}</strong>
              </button>

              <input
                type="text"
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Caption next photo..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none select-text md:w-52 md:flex-none"
              />

              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  haptic?.(8);
                  onOpenCamera(captionDraft.trim());
                  setCaptionDraft('');
                }}
                title="Click photo inside the app"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[12px] font-semibold text-[var(--accent)] active:scale-95 disabled:opacity-50"
              >
                <Camera className="h-4 w-4" weight="duotone" />
                <span className="hidden sm:inline">Click</span>
              </button>

              <label
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] active:scale-95 ${
                  uploading ? 'pointer-events-none opacity-65' : ''
                }`}
              >
                {uploading ? (
                  <>
                    <CircleNotch className="h-4 w-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Images className="h-4 w-4" weight="duotone" />
                    <span>Upload</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  disabled={uploading}
                  onChange={handleGalleryPick}
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
              {FILTERS.map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      haptic?.(5);
                      setFilter(item.id);
                    }}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                    }`}
                  >
                    {item.label} ({counts[item.id] ?? 0})
                  </button>
                );
              })}
            </div>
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
            className="pointer-events-none fixed top-28 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Shared Album Grid */}
      <div
        className="flex-1 overflow-y-auto px-3 py-3.5 md:px-6 md:py-5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {filteredPhotos.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-12 text-center backdrop-blur-md">
            <ImageIcon className="mb-3 h-10 w-10 text-[var(--accent)] opacity-80" />
            <p className="font-editorial m-0 text-[18px] italic text-[var(--text-primary)]">
              No photos in this album filter yet
            </p>
            <p className="m-0 mt-1 text-[12px] text-[var(--text-muted)]">
              Tap Click or Upload above so both of your photos appear here live.
            </p>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {filteredPhotos.map((photo) => {
              const safeSrc = sanitizeImageUrl(photo.src);
              if (!safeSrc) return null;
              const uploaderLabel =
                photo.uploadedBy === 'anvesha'
                  ? 'By Anvesha'
                  : photo.uploadedBy === 'anuj'
                    ? 'By Anuj'
                    : 'Featured';

              return (
                <motion.div
                  key={photo.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-md backdrop-blur-md"
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setLightboxId(photo.id);
                    }}
                    className="relative aspect-[3/4] w-full overflow-hidden bg-black/25 text-left"
                  >
                    <img
                      src={safeSrc}
                      alt={photo.caption || photo.label}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      style={photo.thumbPos ? { objectPosition: photo.thumbPos } : undefined}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                    <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                      {uploaderLabel}
                    </span>
                  </button>

                  {/* Heart Favorite Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      haptic?.(8);
                      onToggleLike(photo);
                    }}
                    aria-label={photo.liked ? 'Remove favorite' : 'Favorite photo'}
                    className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm active:scale-90"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${photo.liked ? 'text-[#e05b6d]' : 'text-white/90'}`}
                      weight={photo.liked ? 'fill' : 'regular'}
                    />
                  </button>

                  {/* Caption + Quick Play Living Portrait */}
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-medium text-[var(--text-primary)]">
                        {photo.caption || photo.label}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatAlbumDate(photo.createdAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(8);
                        onPlayPortrait(photo.id);
                      }}
                      title="Open as Living Portrait"
                      aria-label="Open as Living Portrait"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--accent)] active:scale-90"
                    >
                      <Sparkle className="h-3.5 w-3.5" weight="duotone" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-Screen Album Lightbox */}
      <AnimatePresence>
        {activePhoto && sanitizeImageUrl(activePhoto.src) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white backdrop-blur-md"
          >
            <div
              className="flex items-center justify-between px-4 pb-3"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }}
            >
              <div className="min-w-0">
                <div className="font-editorial truncate text-[17px] italic text-white">
                  {activePhoto.caption || activePhoto.label}
                </div>
                <div className="text-[11px] text-white/60">
                  {activePhoto.uploadedBy === 'anvesha'
                    ? 'Uploaded by Anvesha'
                    : activePhoto.uploadedBy === 'anuj'
                      ? 'Uploaded by Anuj'
                      : 'Featured Memory'}{' '}
                  · {formatAlbumDate(activePhoto.createdAt)}
                </div>
              </div>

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
                alt={activePhoto.caption || activePhoto.label}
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
                  haptic?.(8);
                  onToggleLike(activePhoto);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[12px] font-semibold"
              >
                <Heart
                  className={`h-4 w-4 ${activePhoto.liked ? 'text-[#e05b6d]' : ''}`}
                  weight={activePhoto.liked ? 'fill' : 'regular'}
                />
                <span>{activePhoto.liked ? 'Favorited' : 'Favorite'}</span>
              </button>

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
                  showToast('Applied as Shared App Wallpaper');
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
