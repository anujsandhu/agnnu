import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowsOutSimple,
  Camera,
  CaretLeft,
  CaretRight,
  CircleNotch,
  CloudCheck,
  Crop,
  DownloadSimple,
  FlipHorizontal,
  Heart,
  Image as ImageIcon,
  Info,
  PencilSimple,
  Rows,
  SlidersHorizontal,
  Sparkle,
  SquaresFour,
  TextT,
  Trash,
  UserCircle,
  X
} from '@phosphor-icons/react';
import { Camera3D, SparkStar3D } from './Icons3D.jsx';
import { getCloudinarySrcSet, getCloudinaryThumbUrl } from '../services/cloudinary.js';
import { cacheRemoteMedia, getCachedMediaUrl } from '../utils/imageCache.js';
import { saveAlbumImageToDevice } from '../utils/notifications.js';
import {
  BEAUTY_FILTERS,
  buildEditCssFilter,
  renderEditedImageFile
} from '../utils/photoFilters.js';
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
  if (!photo?.createdAt) return 'Curated Memory';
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

function formatShortTileDate(photo) {
  if (!photo?.createdAt) return 'Featured';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short'
    }).format(new Date(photo.createdAt));
  } catch {
    return '';
  }
}

function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

const AlbumPhotoTile = memo(function AlbumPhotoTile({
  photo,
  safeSrc,
  uploaderName,
  index = 0,
  downloading = false,
  onClick,
  onDownload,
  onToggleLike
}) {
  const thumbSrc = useMemo(() => getCloudinaryThumbUrl(safeSrc, 560), [safeSrc]);
  const thumbSrcSet = useMemo(() => getCloudinarySrcSet(safeSrc), [safeSrc]);
  const [resolvedSrc, setResolvedSrc] = useState(thumbSrc);
  const [loaded, setLoaded] = useState(() => Boolean(photo.img?.complete));

  useEffect(() => {
    let alive = true;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    setResolvedSrc(thumbSrc);
    if (!thumbSrc) return undefined;
    getCachedMediaUrl(thumbSrc).then((cached) => {
      if (!alive) return;
      if (cached) {
        setResolvedSrc(cached);
        setLoaded(true);
      } else if (/^https?:\/\//i.test(thumbSrc)) {
        cacheRemoteMedia(thumbSrc, { signal: ctrl?.signal || null }).catch(() => {});
      }
    });
    return () => {
      alive = false;
      ctrl?.abort?.();
    };
  }, [thumbSrc]);

  const dateShort = formatShortTileDate(photo);
  const resTag = photo.width && photo.height && Math.max(photo.width, photo.height) >= 1600 ? 'HD' : '';

  return (
    <motion.div
      whileTap={{ scale: 0.985 }}
      initial={false}
      className="offscreen-card group mb-3 break-inside-avoid overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] md:mb-4"
    >
      <button
        type="button"
        onClick={onClick}
        className="relative block w-full overflow-hidden bg-[var(--surface-well)] text-left cursor-pointer"
      >
        {!loaded && <SkeletonBlock className="h-48 w-full rounded-none" />}
        <img
          src={resolvedSrc}
          srcSet={resolvedSrc === thumbSrc ? thumbSrcSet : undefined}
          sizes={resolvedSrc === thumbSrc && thumbSrcSet ? '(max-width: 640px) 50vw, 25vw' : undefined}
          decoding="async"
          alt={photo.caption || photo.label || 'Our photo'}
          loading={index < 6 ? 'eager' : 'lazy'}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`block h-auto w-full object-cover transition-transform transition-opacity duration-200 group-hover:scale-[1.02] ${
            loaded ? 'opacity-100' : 'absolute inset-0 h-full opacity-0'
          }`}
        />
        {(resTag || photo.filterLabel) && loaded && (
          <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[9.5px] font-semibold tracking-wide text-white/95">
            {photo.filterLabel || resTag}
          </span>
        )}
      </button>

      {/* Clean Uncluttered Card Metadata & Quick Actions */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={onClick}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          {photo.caption ? (
            <p className="m-0 truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
              {photo.caption}
            </p>
          ) : null}
          <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
            <span className="truncate font-medium text-[var(--text-primary)]/85">{uploaderName}</span>
            <span>·</span>
            <span className="shrink-0">{dateShort}</span>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike?.(photo);
            }}
            aria-label={photo.liked ? 'Remove favorite' : 'Mark favorite'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
              photo.liked
                ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-well)]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" weight={photo.liked ? 'fill' : 'regular'} />
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={(e) => {
              e.stopPropagation();
              onDownload?.(photo);
            }}
            aria-label="Download photo"
            title="Download photo"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-well)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
          >
            {downloading ? (
              <CircleNotch className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <DownloadSimple className="h-3.5 w-3.5" weight="bold" />
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
});

const AlbumView = memo(function AlbumView({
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
  onUpdatePhoto,
  onDeletePhoto,
  onToggleLike,
  haptic
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'anuj' | 'anvesha' | 'favorites'
  const [viewLayout, setViewLayout] = useState('grid'); // 'grid' | 'stack'
  const [lightboxId, setLightboxId] = useState(null);
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTool, setEditTool] = useState('crop'); // 'crop' | 'adjust' | 'filter' | 'caption'
  const [activeAdjustKey, setActiveAdjustKey] = useState('brightness'); // 'brightness' | 'contrast' | 'saturate' | 'warmth'
  const [editRot, setEditRot] = useState(0);
  const [editFlipH, setEditFlipH] = useState(false);
  const [editBrightness, setEditBrightness] = useState(100);
  const [editContrast, setEditContrast] = useState(100);
  const [editSaturate, setEditSaturate] = useState(100);
  const [editWarmth, setEditWarmth] = useState(0);
  const [editFilterId, setEditFilterId] = useState('natural');
  const [editCaption, setEditCaption] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [toast, setToast] = useState('');
  const [heroRenderMode, setHeroRenderMode] = useState('text'); // 'text' | 'emoji'
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');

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
    { id: 'anvesha', label: anveshaName },
    { id: 'favorites', label: 'Favorites' }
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
    if (filter === 'favorites') return orderedPhotos.filter((p) => Boolean(p.liked));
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

  const resetEdits = (captionText = '') => {
    setEditRot(0);
    setEditFlipH(false);
    setEditBrightness(100);
    setEditContrast(100);
    setEditSaturate(100);
    setEditWarmth(0);
    setEditFilterId('natural');
    setEditCaption(captionText);
  };

  useEffect(() => {
    setShowInfoSheet(false);
    setEditOpen(false);
    setEditTool('crop');
    setActiveAdjustKey('brightness');
    const target = filteredPhotos.find((p) => p.id === lightboxId);
    resetEdits(target?.caption || '');
  }, [lightboxId]);

  const activeCssFilter = useMemo(
    () =>
      buildEditCssFilter({
        filterId: editFilterId,
        beautyFactor: 0.65,
        brightness: editBrightness,
        contrast: editContrast,
        saturate: editSaturate,
        warmth: editWarmth
      }),
    [editFilterId, editBrightness, editContrast, editSaturate, editWarmth]
  );

  const hasVisualEdits =
    editRot !== 0 ||
    editFlipH ||
    editBrightness !== 100 ||
    editContrast !== 100 ||
    editSaturate !== 100 ||
    editWarmth !== 0 ||
    editFilterId !== 'natural';

  const hasAnyEdits =
    hasVisualEdits ||
    Boolean(activePhoto && editCaption.trim() !== (activePhoto.caption || '').trim());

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

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const handleDownloadPhoto = async (photo) => {
    const safeUrl = sanitizeImageUrl(photo?.src);
    if (!safeUrl || downloadingId) return;
    haptic?.(8);
    setDownloadingId(photo.id || 'downloading');
    try {
      const stamp = photo.createdAt ? new Date(photo.createdAt).toISOString().slice(0, 10) : 'memory';
      const fileName = `agnnu-${stamp}-${photo.id || 'photo'}.jpg`;
      let targetUrl = safeUrl;
      let tempUrl = '';
      if (hasVisualEdits && photo.id === activePhoto?.id) {
        const rendered = await renderEditedImageFile(safeUrl, {
          rotationDeg: editRot,
          flipH: editFlipH,
          brightness: editBrightness,
          contrast: editContrast,
          saturate: editSaturate,
          warmth: editWarmth,
          filterId: editFilterId,
          fileName
        });
        tempUrl = URL.createObjectURL(rendered.file);
        targetUrl = tempUrl;
      }
      const res = await saveAlbumImageToDevice({
        url: targetUrl,
        fileName
      });
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      if (res?.saved) {
        showToast(res.location ? `Saved to ${res.location}` : 'Saved to device');
      } else {
        showToast('Could not download photo');
      }
    } catch {
      showToast('Could not export edited photo');
    } finally {
      setDownloadingId('');
    }
  };

  const handleApplyAndSaveEdit = async () => {
    if (!activePhoto || savingEdit) return;
    const safeUrl = sanitizeImageUrl(activePhoto.src);
    if (!safeUrl) return;
    haptic?.(10);
    setSavingEdit(true);
    try {
      let editedFile = null;
      let nextFilterLabel = activePhoto.filterLabel || '';
      if (hasVisualEdits) {
        const rendered = await renderEditedImageFile(safeUrl, {
          rotationDeg: editRot,
          flipH: editFlipH,
          brightness: editBrightness,
          contrast: editContrast,
          saturate: editSaturate,
          warmth: editWarmth,
          filterId: editFilterId,
          fileName: `agnnu-edited-${Date.now()}.jpg`
        });
        editedFile = rendered.file;
        nextFilterLabel = rendered.filterLabel || activePhoto.filterLabel || '';
      }
      const nextId = await onUpdatePhoto?.(activePhoto, editedFile, {
        caption: editCaption.trim(),
        filterLabel: nextFilterLabel
      });
      setEditOpen(false);
      resetEdits(editCaption.trim());
      if (nextId && nextId !== activePhoto.id) {
        setLightboxId(nextId);
      }
      showToast('Photo changes saved ✓');
    } catch (err) {
      showToast(err?.message || 'Could not save edits');
    } finally {
      setSavingEdit(false);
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
      anvesha: orderedPhotos.filter((p) => p.uploadedBy === 'anvesha').length,
      favorites: orderedPhotos.filter((p) => Boolean(p.liked)).length
    }),
    [orderedPhotos]
  );

  const getUploaderDisplayName = (photo) => {
    if (photo?.uploadedBy === 'anuj') return anujName;
    if (photo?.uploadedBy === 'anvesha') return anveshaName;
    return 'Curated';
  };

  return (
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]">
      {/* Clean Editorial Header */}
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
                onOpenCamera('');
              }}
              aria-label="Camera or add HD photo"
              className="h-9 rounded-full px-3.5"
            >
              {uploading ? (
                <CircleNotch className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" weight="bold" />
              )}
              <span>{uploading ? 'Uploading HD…' : 'Add photo'}</span>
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
            className="pointer-events-none fixed top-16 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[var(--accent)] px-4.5 py-2 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-[var(--shadow-strong)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Editorial Gallery */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 350))}
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+126px)] md:px-6 md:pt-5 md:pb-[128px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto mb-5 w-full max-w-2xl">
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
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161316]/90 px-3 py-1 text-[11px] font-semibold text-[#F6F1EE]">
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
                  className="pointer-events-auto inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-white/20 bg-[#161316]/90 text-[#F6F1EE] active:scale-95 cursor-pointer"
                >
                  <ArrowsOutSimple className="h-4 w-4" />
                </button>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5">
                <span className="truncate text-[11.5px] font-medium text-white/90">
                  {heroRenderMode === 'emoji' ? 'Made of hearts' : 'Made of “i love you”'}
                </span>

                <div
                  className="pointer-events-auto inline-flex rounded-full border border-white/20 bg-[#161316]/95 p-0.5"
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

        {/* Timeline Filter & Layout Bar */}
        <div className="app-card relative overflow-hidden mx-auto mb-4 w-full max-w-6xl p-3.5">
          <CardArtwork src="/us-cards/bucket.webp" opacity={0.14} />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <SparkStar3D className="h-6.5 w-6.5 shrink-0" />
              <h2 className="font-editorial m-0 text-[18.5px] font-medium italic text-[var(--text-primary)]">
                Shared Album
              </h2>
              <StatusBadge tone="muted">{filteredPhotos.length}</StatusBadge>
              <div
                className="ml-1 inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5"
                role="group"
                aria-label="Gallery layout"
              >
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
                className={`mb-3 w-full break-inside-avoid rounded-[18px] border border-[var(--border-subtle)] md:mb-4 ${hClass}`}
              />
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="mx-auto max-w-md">
            <EmptyState
              icon={<Camera3D className="h-9 w-9" active />}
              title={filter === 'favorites' ? 'No favorite memories yet' : 'No memories in this filter'}
              description={
                filter === 'favorites'
                  ? 'Tap the heart on any album photo to pin your favorites here.'
                  : 'Tap Add photo above to capture with beauty filters or pick HD photos from your gallery.'
              }
              actionLabel={filter === 'favorites' ? 'View all photos' : 'Add HD photo'}
              onAction={() => {
                if (filter === 'favorites') setFilter('all');
                else onOpenCamera('');
              }}
            />
          </div>
        ) : viewLayout === 'stack' ? (
          <div className="py-2">
            <SwipeCardDeck
              items={filteredPhotos}
              onFavorite={(photo) => {
                if (!photo.liked) onToggleLike?.(photo);
                showToast('Marked favorite ❤️');
              }}
              onOpenPhoto={(photo) => {
                haptic?.(6);
                setShowInfoSheet(false);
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
                  <span className="ml-3 h-px flex-1 bg-[var(--border-subtle)]" />
                </div>
                <div className="columns-2 gap-3 sm:columns-3 md:gap-4 lg:columns-4">
                  {gIdx === 0 && uploading && (
                    <SkeletonBlock className="mb-3 h-52 w-full break-inside-avoid rounded-[18px] border border-[var(--border-subtle)] md:mb-4" />
                  )}
                  {group.items.map((photo, idx) => {
                    const safeSrc = sanitizeImageUrl(photo.src);
                    if (!safeSrc) return null;

                    return (
                      <AlbumPhotoTile
                        key={photo.id}
                        photo={photo}
                        safeSrc={safeSrc}
                        uploaderName={getUploaderDisplayName(photo)}
                        index={idx}
                        downloading={downloadingId === photo.id}
                        onDownload={handleDownloadPhoto}
                        onToggleLike={onToggleLike}
                        onClick={() => {
                          haptic?.(6);
                          setShowInfoSheet(false);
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

      {/* Native-Grade 3-Mode Gallery Lightbox (Viewer / Info Sheet / Editor) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activePhoto && sanitizeImageUrl(activePhoto.src) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[110] flex flex-col bg-black text-[#F6F1EE]"
              >
                {/* Top Navigation Header (Viewer mode only — clean back + timestamp + Living Art) */}
                {!editOpen && !showInfoSheet && (
                  <div
                    className="flex shrink-0 items-center justify-between gap-3 px-3.5 pb-2.5"
                    style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setLightboxId(null)}
                        aria-label="Close photo"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowLeft className="h-5.5 w-5.5" weight="bold" />
                      </button>
                      <div className="min-w-0">
                        <div className="truncate text-[16px] font-semibold tracking-tight text-white">
                          {formatPhotoDateLabel(activePhoto, todayIstKey)}
                        </div>
                        <div className="truncate text-[12px] text-white/65">
                          {activePhoto.createdAt ? formatPhotoMetaTime(activePhoto) : getUploaderDisplayName(activePhoto)}
                          {activePhoto.createdAt ? ` · ${getUploaderDisplayName(activePhoto)}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const id = activePhoto.id;
                          setLightboxId(null);
                          onPlayPortrait(id);
                        }}
                        aria-label="Open Living Portrait"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/16 bg-[#1C1C1E] px-3 text-[11.5px] font-semibold text-white hover:bg-white/14 cursor-pointer"
                      >
                        <Sparkle className="h-3.5 w-3.5 text-[#D98A99]" weight="fill" />
                        <span>Living Art</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Main Photo Canvas */}
                <div
                  className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${
                    showInfoSheet ? 'px-4 pt-6 pb-2' : 'px-2 md:px-14'
                  }`}
                  style={
                    showInfoSheet || editOpen
                      ? { paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }
                      : undefined
                  }
                >
                  {!editOpen && !showInfoSheet && filteredPhotos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = filteredPhotos[(lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length];
                        setLightboxId(prev.id);
                      }}
                      aria-label="Previous photo"
                      className="hidden md:inline-flex absolute left-5 z-20 h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white cursor-pointer"
                    >
                      <CaretLeft className="h-5 w-5" />
                    </button>
                  )}

                  <PinchZoomViewer
                    src={sanitizeImageUrl(activePhoto.src)}
                    alt={activePhoto.caption || activePhoto.label || 'Our photo'}
                    itemKey={activePhoto.id}
                    rotationDeg={editRot}
                    flipH={editFlipH}
                    cssFilter={activeCssFilter}
                    compact={editOpen || showInfoSheet}
                    onDismiss={() => {
                      if (editOpen) {
                        resetEdits(activePhoto.caption || '');
                        setEditOpen(false);
                      } else if (showInfoSheet) {
                        setShowInfoSheet(false);
                      } else {
                        setLightboxId(null);
                      }
                    }}
                    onNext={() => {
                      if (!editOpen && filteredPhotos.length > 1) {
                        const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                        setLightboxId(next.id);
                      }
                    }}
                    onPrev={() => {
                      if (!editOpen && filteredPhotos.length > 1) {
                        const prev = filteredPhotos[(lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length];
                        setLightboxId(prev.id);
                      }
                    }}
                    onDoubleTapAction={() => {
                      if (!editOpen && !activePhoto.liked) onToggleLike?.(activePhoto);
                    }}
                    onLongPressAction={() => {
                      if (!editOpen) setShowInfoSheet((v) => !v);
                    }}
                  />

                  {!editOpen && !showInfoSheet && filteredPhotos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                        setLightboxId(next.id);
                      }}
                      aria-label="Next photo"
                      className="hidden md:inline-flex absolute right-5 z-20 h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white cursor-pointer"
                    >
                      <CaretRight className="h-5 w-5" />
                    </button>
                  )}
                </div>

                {/* MODE 2: Clean Slide-Up Photo Information Sheet */}
                <AnimatePresence>
                  {showInfoSheet && !editOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 24 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="shrink-0 rounded-t-[28px] border-t border-white/12 bg-[#161518] px-5 pt-4 pb-24 text-[#F6F1EE] shadow-[0_-18px_48px_rgba(0,0,0,0.6)]"
                    >
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[17px] font-bold tracking-tight text-white">
                            {activePhoto.createdAt ? formatPhotoMetaTime(activePhoto) : 'Curated Memory'}
                          </div>
                          <div className="mt-0.5 truncate text-[12.5px] text-white/65">
                            {activePhoto.caption || activePhoto.label || 'Shared Album Memory'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            haptic?.(6);
                            setShowInfoSheet(false);
                            setEditOpen(true);
                          }}
                          className="shrink-0 rounded-full bg-[#D98A99]/18 px-3.5 py-1 text-[12px] font-semibold text-[#F6B2BE] cursor-pointer"
                        >
                          Adjust
                        </button>
                      </div>

                      <div className="mb-3 border-t border-white/10 pt-3">
                        <div className="text-[13px] font-semibold text-white">
                          {activePhoto.width && activePhoto.height
                            ? `${((activePhoto.width * activePhoto.height) / 1_000_000).toFixed(1)} MP · ${activePhoto.width} × ${activePhoto.height}`
                            : 'High Resolution Memory'}
                          {formatFileSize(activePhoto.bytes) ? ` · ${formatFileSize(activePhoto.bytes)}` : ''}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-white/55">
                          {activePhoto.filterLabel ? `Filter: ${activePhoto.filterLabel} · ` : ''}JPEG Image
                        </div>
                      </div>

                      <div className="space-y-2.5 text-[13px]">
                        <div className="flex items-center gap-3 text-white/85">
                          <UserCircle className="h-5 w-5 shrink-0 text-[#D98A99]" />
                          <span>Uploaded by {getUploaderDisplayName(activePhoto)}</span>
                        </div>
                        <div className="flex items-center gap-3 text-white/85">
                          <CloudCheck className="h-5 w-5 shrink-0 text-emerald-400" />
                          <span>{activePhoto.cloudinaryPublicId ? 'Synced with cloud' : 'Stored locally'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const id = activePhoto.id;
                            setLightboxId(null);
                            onPlayPortrait(id);
                          }}
                          className="flex w-full items-center justify-between rounded-xl bg-white/6 px-3 py-2 text-left text-white hover:bg-white/10 cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 font-medium">
                            <ImageIcon className="h-4.5 w-4.5 text-[#D98A99]" />
                            <span>View in Living Portrait</span>
                          </span>
                          <CaretRight className="h-4 w-4 text-white/50" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* MODE 1 & 2 FOOTER: Thumbnail Filmstrip + Floating Gallery Pill Bar */}
                {!editOpen && (
                  <div
                    className={`${showInfoSheet ? 'fixed inset-x-0 bottom-0 z-30' : 'shrink-0'} flex flex-col gap-2.5 px-4 pt-2`}
                    style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 14px)' }}
                  >
                    {!showInfoSheet && filteredPhotos.length > 1 && (
                      <div className="no-scrollbar mx-auto flex max-w-full items-center gap-1.5 overflow-x-auto px-2 py-1">
                        {filteredPhotos.map((p) => {
                          const s = sanitizeImageUrl(p.src);
                          const isCurr = p.id === activePhoto.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                haptic?.(4);
                                setLightboxId(p.id);
                              }}
                              aria-label={p.caption || p.label || 'Select photo'}
                              className={`h-11 w-8.5 shrink-0 overflow-hidden rounded-[6px] transition-all cursor-pointer ${
                                isCurr
                                  ? 'scale-105 ring-2 ring-white opacity-100'
                                  : 'opacity-45 hover:opacity-80'
                              }`}
                            >
                              {s && <img src={s} alt="" className="h-full w-full object-cover" loading="lazy" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mx-auto flex w-full max-w-sm items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={downloadingId === activePhoto.id}
                        onClick={() => handleDownloadPhoto(activePhoto)}
                        aria-label="Save HD photo"
                        title="Save HD photo"
                        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/12 bg-[#1D1D20]/95 text-white shadow-lg hover:bg-white/16 disabled:opacity-55 cursor-pointer"
                      >
                        {downloadingId === activePhoto.id ? (
                          <CircleNotch className="h-5 w-5 animate-spin" />
                        ) : (
                          <DownloadSimple className="h-5 w-5" weight="bold" />
                        )}
                      </button>

                      <div className="flex h-12 flex-1 items-center justify-around rounded-full border border-white/12 bg-[#1D1D20]/95 px-2 shadow-lg">
                        <button
                          type="button"
                          onClick={() => onToggleLike?.(activePhoto)}
                          aria-label={activePhoto.liked ? 'Unfavorite photo' : 'Favorite photo'}
                          className={`inline-flex h-10 w-11 items-center justify-center rounded-full transition-colors cursor-pointer ${
                            activePhoto.liked ? 'text-[#F47286]' : 'text-white hover:bg-white/10'
                          }`}
                        >
                          <Heart className="h-5.5 w-5.5" weight={activePhoto.liked ? 'fill' : 'regular'} />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            haptic?.(6);
                            setShowInfoSheet(false);
                            setEditOpen(true);
                          }}
                          aria-label="Edit photo"
                          title="Edit photo"
                          className="inline-flex h-10 w-11 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
                        >
                          <PencilSimple className="h-5.5 w-5.5" />
                        </button>

                        {activePhoto.isCustom ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePhoto(activePhoto)}
                            aria-label="Delete photo"
                            title="Delete photo"
                            className="inline-flex h-10 w-11 items-center justify-center rounded-full text-white hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                          >
                            <Trash className="h-5.5 w-5.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const id = activePhoto.id;
                              setLightboxId(null);
                              onPlayPortrait(id);
                            }}
                            aria-label="Living Portrait"
                            title="Living Portrait"
                            className="inline-flex h-10 w-11 items-center justify-center rounded-full text-[#D98A99] hover:bg-white/10 cursor-pointer"
                          >
                            <Sparkle className="h-5.5 w-5.5" weight="fill" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          setShowInfoSheet((v) => !v);
                        }}
                        aria-label="Photo details"
                        aria-expanded={showInfoSheet}
                        className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border shadow-lg transition-colors cursor-pointer ${
                          showInfoSheet
                            ? 'border-white bg-white text-black'
                            : 'border-white/12 bg-[#1D1D20]/95 text-white hover:bg-white/16'
                        }`}
                      >
                        <Info className="h-5.5 w-5.5" weight={showInfoSheet ? 'fill' : 'regular'} />
                      </button>
                    </div>
                  </div>
                )}

                {/* MODE 3: Native Photo Editor Footer (Crop/Rotate / Adjust / Filter / Caption + Cancel / Save) */}
                {editOpen && (
                  <div
                    className="shrink-0 bg-gradient-to-t from-black via-black/95 to-transparent px-4 pt-2"
                    style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 14px)' }}
                  >
                    {/* Active Tool Sub-panel */}
                    <div className="mx-auto mb-3 max-w-md">
                      {editTool === 'crop' && (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              setEditRot((r) => (r + 270) % 360);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-[#1D1D20] px-3.5 text-[12px] font-semibold text-white cursor-pointer"
                          >
                            <ArrowCounterClockwise className="h-4 w-4 text-[#D98A99]" />
                            <span>-90°</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              setEditRot((r) => (r + 90) % 360);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-[#1D1D20] px-3.5 text-[12px] font-semibold text-white cursor-pointer"
                          >
                            <ArrowClockwise className="h-4 w-4 text-[#D98A99]" />
                            <span>Rotate +90°</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              setEditFlipH((f) => !f);
                            }}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold cursor-pointer ${
                              editFlipH
                                ? 'border-[#D98A99] bg-[#D98A99]/22 text-[#F6B2BE]'
                                : 'border-white/15 bg-[#1D1D20] text-white'
                            }`}
                          >
                            <FlipHorizontal className="h-4 w-4" />
                            <span>Flip</span>
                          </button>
                        </div>
                      )}

                      {editTool === 'adjust' && (
                        <div className="space-y-2 rounded-2xl border border-white/12 bg-[#161518] p-3">
                          <div className="flex items-center justify-between gap-1.5">
                            {[
                              { id: 'brightness', label: 'Brightness', val: editBrightness },
                              { id: 'contrast', label: 'Contrast', val: editContrast },
                              { id: 'saturate', label: 'Color', val: editSaturate },
                              { id: 'warmth', label: 'Warmth', val: editWarmth }
                            ].map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveAdjustKey(item.id)}
                                className={`flex-1 rounded-xl py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  activeAdjustKey === item.id
                                    ? 'bg-[#D98A99] text-[#180D11]'
                                    : 'bg-white/6 text-white/75'
                                }`}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                          {(() => {
                            const cfg = {
                              brightness: { label: 'Brightness', v: editBrightness, set: setEditBrightness, min: 65, max: 140 },
                              contrast: { label: 'Contrast', v: editContrast, set: setEditContrast, min: 70, max: 145 },
                              saturate: { label: 'Saturation', v: editSaturate, set: setEditSaturate, min: 40, max: 165 },
                              warmth: { label: 'Warmth', v: editWarmth, set: setEditWarmth, min: 0, max: 45 }
                            }[activeAdjustKey];
                            return (
                              <div className="flex items-center gap-3 px-1 pt-0.5">
                                <span className="font-mono-num w-10 text-[11px] font-semibold text-[#F6B2BE]">
                                  {cfg.v}%
                                </span>
                                <input
                                  type="range"
                                  min={cfg.min}
                                  max={cfg.max}
                                  value={cfg.v}
                                  onChange={(e) => cfg.set(Number(e.target.value))}
                                  className="h-1.5 flex-1 accent-[#D98A99] cursor-pointer"
                                />
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {editTool === 'filter' && (
                        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-1">
                          {BEAUTY_FILTERS.map((bf) => (
                            <button
                              key={bf.id}
                              type="button"
                              onClick={() => {
                                haptic?.(4);
                                setEditFilterId(bf.id);
                              }}
                              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer ${
                                editFilterId === bf.id
                                  ? 'border-[#D98A99] bg-[#D98A99] text-[#180D11]'
                                  : 'border-white/14 bg-[#1D1D20] text-white/85'
                              }`}
                            >
                              <span
                                className="h-3 w-3 rounded-full border border-white/30"
                                style={{ background: bf.swatch }}
                              />
                              <span>{bf.label}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {editTool === 'caption' && (
                        <input
                          type="text"
                          value={editCaption}
                          onChange={(e) => setEditCaption(e.target.value)}
                          placeholder="Add photo caption…"
                          className="h-10 w-full rounded-full border border-white/16 bg-[#1D1D20] px-4 text-[12.5px] text-white placeholder:text-white/45 focus:border-[#D98A99] focus:outline-none select-text"
                        />
                      )}
                    </div>

                    {/* Circular Editor Tool Icons */}
                    <div className="mx-auto mb-3.5 flex max-w-sm items-center justify-around gap-2">
                      {[
                        { id: 'crop', label: 'Rotate', Icon: Crop },
                        { id: 'adjust', label: 'Adjust', Icon: SlidersHorizontal },
                        { id: 'filter', label: 'Filter', Icon: Sparkle },
                        { id: 'caption', label: 'Caption', Icon: TextT }
                      ].map(({ id, label, Icon }) => {
                        const active = editTool === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              haptic?.(5);
                              setEditTool(id);
                            }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer"
                          >
                            <span
                              className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                                active
                                  ? 'border-[#D98A99] bg-[#2D2228] text-[#F6B2BE]'
                                  : 'border-white/10 bg-[#1D1D20] text-white/85 hover:bg-white/12'
                              }`}
                            >
                              <Icon className="h-5 w-5" weight={active ? 'fill' : 'regular'} />
                            </span>
                            <span className={`text-[11px] font-medium ${active ? 'text-[#F6B2BE]' : 'text-white/65'}`}>
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Bottom Cancel / Reset / Save Bar */}
                    <div className="mx-auto flex max-w-md items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          resetEdits(activePhoto.caption || '');
                          setEditOpen(false);
                        }}
                        className="inline-flex h-11 items-center justify-center rounded-full bg-[#242428] px-6 text-[13px] font-semibold text-white hover:bg-white/16 cursor-pointer"
                      >
                        Cancel
                      </button>

                      {hasAnyEdits && (
                        <button
                          type="button"
                          onClick={() => resetEdits(activePhoto.caption || '')}
                          className="text-[12px] font-semibold text-white/65 hover:text-white cursor-pointer"
                        >
                          Reset
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!hasAnyEdits || savingEdit}
                        onClick={handleApplyAndSaveEdit}
                        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#D98A99] px-7 text-[13px] font-semibold text-[#180D11] disabled:opacity-45 cursor-pointer"
                      >
                        {savingEdit && <CircleNotch className="h-4 w-4 animate-spin" />}
                        <span>{savingEdit ? 'Saving…' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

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
});

export default AlbumView;
