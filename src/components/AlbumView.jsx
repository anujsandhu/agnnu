import './editorial.css';
import './album.css';
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowLeft,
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
  MagnifyingGlass,
  PencilSimple,
  Rows,
  Shuffle,
  SlidersHorizontal,
  Sparkle,
  SquaresFour,
  TextT,
  Trash,
  UserCircle,
  X
} from '@phosphor-icons/react';
import Premium3DIcon from './Premium3DIcon.jsx';
import { getCloudinarySrcSet, getCloudinaryThumbUrl } from '../services/cloudinary.js';
import { cacheRemoteMedia, acquireCachedMediaUrl } from '../utils/imageCache.js';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import { saveAlbumImageToDevice } from '../utils/notifications.js';
import {
  BEAUTY_FILTERS,
  buildEditCssFilter,
  renderEditedImageFile
} from '../utils/photoFilters.js';
import { M3_TOAST_MOTION } from '../utils/androidMotion.js';
import { getIstDateKey } from '../utils/istTime.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { LongPressButton } from './gestures/GesturePrimitives.jsx';
import { PinchZoomViewer } from './gestures/PinchZoomViewer.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { SwipeCardDeck } from './gestures/SwipeCardDeck.jsx';
import { Button } from './ui/Button.jsx';
import { ConfirmDialog } from './ui/Dialog.jsx';
import { EmptyState } from './ui/EmptyState.jsx';
import { InAppSelect } from './ui/InAppSelect.jsx';

const PortraitCanvas = lazy(() => import('./PortraitCanvas.jsx'));

function formatPhotoDateLabel(photo, todayKey) {
  if (!photo?.isCustom || !photo?.createdAt) return 'Curated photos';
  const dateKey = getIstDateKey(new Date(photo.createdAt).getTime());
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

function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function photoTitle(photo) {
  return String(photo.caption || photo.label || 'Album photo');
}

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'name', label: 'Name A–Z' },
  { id: 'timeline', label: 'Group by month' }
];

const TILE_RATIOS = [0.8, 1.36, 0.92, 0.72, 1.18];

function tileAspectRatio(photo, index, loadedRatio) {
  if (!photo.isCustom) return TILE_RATIOS[index % TILE_RATIOS.length];
  const naturalRatio = Number(photo.width) / Number(photo.height);
  const ratio = Number.isFinite(naturalRatio) && naturalRatio > 0 ? naturalRatio : loadedRatio;
  return ratio ? Math.min(1.65, Math.max(0.62, ratio)) : 0.86;
}

const AlbumPhotoTile = memo(function AlbumPhotoTile({
  photo,
  safeSrc,
  index = 0,
  eager,
  onClick,
  onLongPress
}) {
  const thumbSrc = useMemo(() => getCloudinaryThumbUrl(safeSrc, 560), [safeSrc]);
  const thumbSrcSet = useMemo(() => getCloudinarySrcSet(safeSrc), [safeSrc]);
  const [resolvedSrc, setResolvedSrc] = useState(thumbSrc);
  const [loadResult, setLoadResult] = useState(null);
  const loaded = loadResult?.src === resolvedSrc && loadResult.status === 'loaded';
  const unavailable = loadResult?.src === resolvedSrc && loadResult.status === 'unavailable';

  useEffect(() => {
    let alive = true;
    let lease;
    setResolvedSrc(thumbSrc);
    if (!thumbSrc) return undefined;
    acquireCachedMediaUrl(thumbSrc).then((cached) => {
      if (!alive) {
        cached?.release();
        return;
      }
      lease = cached;
      if (cached) setResolvedSrc(cached.url);
    });
    return () => {
      alive = false;
      lease?.release();
    };
  }, [thumbSrc]);

  const resTag = photo.width && photo.height && Math.max(photo.width, photo.height) >= 1600 ? 'HD' : '';

  return (
    <LongPressButton
      initial={false}
      className="album-tile album-card"
      data-notification-id={photo.id}
      aria-label={photoTitle(photo)}
      onPress={onClick}
      onLongPress={onLongPress}
    >
      <span className="album-tile-media" style={{ aspectRatio: tileAspectRatio(photo, index, loaded ? loadResult.ratio : null) }}>
        {!loaded && !unavailable && <span aria-hidden="true" className="skeleton-shimmer absolute inset-0" />}
        {unavailable ? <span className="album-image-fallback"><ImageIcon size={25} /> Photo unavailable</span> : <img
          src={resolvedSrc}
          srcSet={resolvedSrc === thumbSrc ? thumbSrcSet : undefined}
          sizes={resolvedSrc === thumbSrc && thumbSrcSet ? '(max-width: 639px) 50vw, (max-width: 959px) 33vw, 260px' : undefined}
          decoding="async"
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            setLoadResult({ src: resolvedSrc, status: 'loaded', ratio: naturalWidth / naturalHeight });
            if (resolvedSrc === thumbSrc && /^https?:/i.test(thumbSrc)) cacheRemoteMedia(thumbSrc).catch(() => {});
          }}
          onError={() => {
            if (resolvedSrc !== safeSrc) setResolvedSrc(safeSrc);
            else setLoadResult({ src: resolvedSrc, status: 'unavailable' });
          }}
          className={loaded ? 'is-loaded' : undefined}
          style={{ objectPosition: photo.thumbPos || undefined }}
        />}
        {resTag && loaded && <span className="album-tile-tag" aria-hidden="true">{resTag}</span>}
        {photo.liked && <span className="album-tile-favorite" aria-hidden="true"><Heart size={14} weight="fill" /></span>}
      </span>
    </LongPressButton>
  );
});

const AlbumView = memo(function AlbumView({
  portraits,
  notificationFocus,
  loadingPortraits = false,
  me,
  profiles,
  onOpenSettings,
  onSwitchMe,
  uploading,
  onOpenCamera,
  onUpdatePhoto,
  onDeletePhoto,
  onToggleLike,
  haptic
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'anuj' | 'anvesha' | 'favorites'
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [viewLayout, setViewLayout] = useState('grid'); // 'grid' | 'stack'
  const [lightboxId, setLightboxId] = useState(null);
  const albumNotice = notificationFocus?.target === 'album' ? notificationFocus : null;
  useEffect(() => {
    if (!albumNotice) return;
    setLightboxId(null);
    setFilter('all');
    setSearch('');
    setViewLayout('grid');
  }, [albumNotice]);
  useNotificationHighlight(albumNotice, 'album');
  const showInfoOnOpen = useRef(false);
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
  const [portraitSeed] = useState(Math.random);
  const [unavailablePortraits, setUnavailablePortraits] = useState(() => new Set());
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');
  const closePhotoRef = useRef(null);
  const photoOpenerRef = useRef(null);
  const libraryTitleRef = useRef(null);
  const searchRef = useRef(null);

  const todayIstKey = getIstDateKey();
  const portraitOptions = useMemo(() => portraits.flatMap((photo) => {
    const src = sanitizeImageUrl(photo.src);
    return src && !unavailablePortraits.has(src) ? [{ photo, src }] : [];
  }), [portraits, unavailablePortraits]);
  const portrait = portraitOptions[Math.floor(portraitSeed * portraitOptions.length)];
  const skipUnavailablePortrait = useCallback((src) => {
    setUnavailablePortraits((previous) => previous.has(src) ? previous : new Set(previous).add(src));
  }, []);

  const myProfile = profiles?.[me] || {};
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const anujName = profiles?.anuj?.displayName || 'Anuj';
  const anveshaName = profiles?.anvesha?.displayName || 'Anvesha';
  const uploaderNames = useMemo(() => ({ anuj: anujName, anvesha: anveshaName, featured: 'Curated' }), [anujName, anveshaName]);
  const filters = [
    { id: 'all', label: 'All photos' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'anuj', label: anujName },
    { id: 'anvesha', label: anveshaName }
  ];

  const orderedPhotos = useMemo(() => {
    if (sort === 'name') return [...portraits].sort((a, b) => photoTitle(a).localeCompare(photoTitle(b), undefined, { sensitivity: 'base' }));
    const direction = sort === 'oldest' ? 1 : -1;
    const customs = portraits.filter((p) => p.isCustom).sort((a, b) => direction * ((a.createdAt || 0) - (b.createdAt || 0)));
    const builtIns = portraits.filter((p) => !p.isCustom);
    return [...customs, ...builtIns];
  }, [portraits, sort]);

  const searchTerm = search.trim().toLocaleLowerCase();
  const filteredPhotos = useMemo(() => orderedPhotos.filter((photo) => {
    const matchesFilter = filter === 'all' || (filter === 'favorites' ? photo.liked : photo.uploadedBy === filter);
    if (!matchesFilter || !searchTerm) return matchesFilter;
    return [photo.caption, photo.label, uploaderNames[photo.uploadedBy]]
      .some((text) => typeof text === 'string' && text.toLocaleLowerCase().includes(searchTerm));
  }), [orderedPhotos, filter, searchTerm, uploaderNames]);

  const photoSections = useMemo(() => {
    if (sort !== 'timeline') return [{ label: '', items: filteredPhotos }];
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
  }, [filteredPhotos, todayIstKey, sort]);

  const viewerPhotos = filteredPhotos;
  const lightboxIndex = viewerPhotos.findIndex((p) => p.id === lightboxId);
  const activePhoto = viewerPhotos[lightboxIndex] || null;
  const viewerOpen = Boolean(activePhoto);

  const openPhoto = (photo, opener, withDetails = false) => {
    showInfoOnOpen.current = withDetails;
    haptic?.(6);
    photoOpenerRef.current = opener || libraryTitleRef.current;
    setLightboxId(photo.id);
  };

  const clearSearch = () => {
    setSearch('');
    searchRef.current?.focus();
  };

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
    setShowInfoSheet(showInfoOnOpen.current);
    showInfoOnOpen.current = false;
    setEditOpen(false);
    setEditTool('crop');
    setActiveAdjustKey('brightness');
    resetEdits(activePhoto?.caption || '');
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

  const stepPhoto = (direction) => {
    if (viewerPhotos.length < 2 || editOpen || showInfoSheet) return;
    const next = (lightboxIndex + direction + viewerPhotos.length) % viewerPhotos.length;
    setLightboxId(viewerPhotos[next].id);
  };

  const dismissPhotoLayer = () => {
    if (savingEdit) return;
    if (editOpen) {
      resetEdits(activePhoto?.caption || '');
      setEditOpen(false);
    } else if (showInfoSheet) {
      setShowInfoSheet(false);
    } else {
      setLightboxId(null);
    }
  };

  useEffect(() => {
    if (!viewerOpen) return undefined;
    const opener = photoOpenerRef.current;
    closePhotoRef.current?.focus();
    return () => {
      const target = opener?.isConnected ? opener : libraryTitleRef.current;
      target?.focus({ preventScroll: true });
    };
  }, [viewerOpen]);

  useEffect(() => {
    if (!viewerOpen || confirmDeletePhoto) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') dismissPhotoLayer();
      else if (e.key === 'ArrowRight') stepPhoto(1);
      else if (e.key === 'ArrowLeft') stepPhoto(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    const onBack = (e) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      dismissPhotoLayer();
    };
    window.addEventListener('agnnu:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('agnnu:back', onBack);
    };
  }, [viewerOpen, activePhoto, viewerPhotos, lightboxIndex, editOpen, showInfoSheet, confirmDeletePhoto, savingEdit]);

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

  const getUploaderDisplayName = (photo) => {
    if (photo?.uploadedBy === 'anuj') return anujName;
    if (photo?.uploadedBy === 'anvesha') return anveshaName;
    return 'Curated';
  };

  return (
    <section className="album-experience relative z-10 flex h-full min-w-0 w-full flex-col text-[var(--text-primary)]">
      <header className="album-topbar">
        <div className="album-topbar-inner">
          <h1 className="album-topbar-title">Album</h1>
          <div className="album-header-actions">
            <Button
              variant="primary"
              size="sm"
              disabled={uploading}
              onClick={() => {
                haptic?.(8);
                onOpenCamera('');
              }}
              aria-label="Camera or add HD photo"
              className="album-add"
            >
              {uploading ? <CircleNotch size={16} className="animate-spin" /> : <Camera size={17} />}
              <span>{uploading ? 'Uploading…' : 'Add photo'}</span>
            </Button>
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                (onOpenSettings || onSwitchMe)?.();
              }}
              aria-label="Open profile and settings"
              className="album-profile-button"
            >
              <AvatarChip src={myProfile.avatarUrl} name={myDisplayName} size="size-9" isPartner={me === 'anvesha'} />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {toast && (
          <motion.div {...M3_TOAST_MOTION} role="status" className="album-toast">
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <PullToRefresh
        onRefresh={() => new Promise((resolve) => setTimeout(resolve, 350))}
        className="album-scroll min-h-0 flex-1 overflow-y-auto"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="album-content">
          {portrait ? (
            <div className="album-living-portrait">
              <Suspense fallback={null}>
                <PortraitCanvas
                  key={portrait.src}
                  src={portrait.src}
                  image={portrait.photo.img}
                  focal={portrait.photo.focal}
                  label={`Living portrait of ${photoTitle(portrait.photo)}`}
                  onUnavailable={skipUnavailablePortrait}
                />
              </Suspense>
            </div>
          ) : loadingPortraits ? <SkeletonBlock className="album-living-portrait" /> : null}

          <section className="album-library" data-notification-anchor="album" aria-labelledby="album-library-title">
            <div className="album-library-header">
              <div className="album-library-title">
                <h2 id="album-library-title" ref={libraryTitleRef} tabIndex={-1}>Photo library</h2>
                <span role="status">{filteredPhotos.length} {filteredPhotos.length === 1 ? 'photo' : 'photos'}</span>
              </div>
              <div className="album-library-actions">
                <button type="button" aria-label="Shuffle photos" title="Shuffle photos" className="album-shuffle"
                  disabled={filteredPhotos.length === 0} onClick={(event) => openPhoto(filteredPhotos[Math.floor(Math.random() * filteredPhotos.length)], event.currentTarget)}>
                  <Shuffle size={19} />
                </button>
                <div className="album-control-group album-layout-group" role="group" aria-label="Gallery layout">
                  <button type="button" aria-label="Masonry layout" title="Masonry layout" aria-pressed={viewLayout === 'grid'} onClick={() => {
                    haptic?.(5);
                    setViewLayout('grid');
                  }}>
                    <SquaresFour size={20} weight={viewLayout === 'grid' ? 'fill' : 'regular'} />
                  </button>
                  <button type="button" aria-label="Interactive swipe stack" title="Swipe stack" aria-pressed={viewLayout === 'stack'} onClick={() => {
                    haptic?.(5);
                    setViewLayout('stack');
                  }}>
                    <Rows size={20} weight={viewLayout === 'stack' ? 'fill' : 'regular'} />
                  </button>
                </div>
              </div>
            </div>
            <div className="album-browse-controls">
              <div className="album-search">
                <MagnifyingGlass size={17} aria-hidden="true" />
                <input ref={searchRef} type="search" aria-label="Search photos" placeholder="Search photos" value={search}
                  onChange={(event) => setSearch(event.target.value)} />
                {search && <button type="button" aria-label="Clear photo search" onClick={clearSearch}><X size={15} /></button>}
              </div>
              <InAppSelect value={sort} options={SORT_OPTIONS} onChange={setSort} onHaptic={haptic} title="Sort photos" className="album-sort" />
            </div>
            <div className="album-filters" role="group" aria-label="Filter photos" data-no-tab-swipe>
              {filters.map((item) => (
                <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => {
                  haptic?.(5);
                  setFilter(item.id);
                }}>
                  {item.id === 'favorites' && <Heart size={14} aria-hidden="true" weight={filter === 'favorites' ? 'fill' : 'regular'} />}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {loadingPortraits && filteredPhotos.length === 0 ? (
              <div className="album-grid" aria-label="Loading photos">
                {[0, 1, 2, 3].map((item) => <SkeletonBlock key={item} className="album-grid-skeleton rounded-xl" />)}
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="album-empty">
                <EmptyState
                  icon={<Premium3DIcon name={filter === 'favorites' ? 'heart' : 'camera'} size={42} />}
                  title={searchTerm ? 'No matching photos' : filter === 'favorites' ? 'No favorites yet' : 'No photos here yet'}
                  description={!searchTerm && filter === 'favorites' ? 'Tap the heart in the photo viewer to save it here.' : undefined}
                  actionLabel={searchTerm ? 'Clear search' : filter !== 'all' ? 'View all photos' : undefined}
                  onAction={searchTerm ? clearSearch : filter !== 'all' ? () => setFilter('all') : undefined}
                />
              </div>
            ) : viewLayout === 'stack' ? (
              <div className="album-stack">
                <SwipeCardDeck
                  key={JSON.stringify([filter, sort, searchTerm])}
                  items={filteredPhotos}
                  onFavorite={(photo) => {
                    if (!photo.liked) onToggleLike?.(photo);
                    showToast('Added to favorites');
                  }}
                  onOpenPhoto={openPhoto}
                />
              </div>
            ) : (
              <div className="album-timeline">
                {photoSections.map((group, groupIndex) => (
                  <section key={group.label} className="album-month" aria-label={group.label || 'Photo gallery'}>
                    {group.label && <h3>{group.label}</h3>}
                    <div className="album-grid" style={{ '--album-wide-columns': group.items.length >= 8 ? 4 : 3 }}>
                      {groupIndex === 0 && uploading && <SkeletonBlock className="album-grid-skeleton rounded-xl" />}
                      {group.items.map((photo, index) => {
                        const safeSrc = sanitizeImageUrl(photo.src);
                        return safeSrc && <AlbumPhotoTile
                          key={photo.id}
                          photo={photo}
                          safeSrc={safeSrc}
                          index={index}
                          eager={groupIndex === 0 && index < 6}
                          onClick={(event) => openPhoto(photo, event.currentTarget)}
                          onLongPress={(tile) => openPhoto(photo, tile, true)}
                        />;
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        </div>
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
                className="album-viewer fixed inset-0 z-[110]"
                role="dialog"
                aria-modal="true"
                aria-label="Album photo viewer"
                onKeyDown={(event) => {
                  if (event.key !== 'Tab') return;
                  const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
                  const first = controls[0];
                  const last = controls.at(-1);
                  if (event.shiftKey && event.target === first) {
                    event.preventDefault();
                    last?.focus();
                  } else if (!event.shiftKey && event.target === last) {
                    event.preventDefault();
                    first?.focus();
                  }
                }}
              >
                <header className="album-viewer-header">
                  <button
                    type="button"
                    ref={closePhotoRef}
                    onClick={() => {
                      if (editOpen || showInfoSheet) dismissPhotoLayer();
                      else setLightboxId(null);
                    }}
                    aria-label={editOpen || showInfoSheet ? 'Back to photo' : 'Close photo'}
                    className="album-viewer-back"
                    disabled={savingEdit}
                  >
                    <ArrowLeft size={22} />
                  </button>
                  <div className="album-viewer-title">
                    <h2>{editOpen ? 'Edit photo' : photoTitle(activePhoto)}</h2>
                    <p>
                      {!editOpen && viewerPhotos.length > 1 && <span>{lightboxIndex + 1} / {viewerPhotos.length} · </span>}
                      {activePhoto.createdAt ? formatPhotoMetaTime(activePhoto) : getUploaderDisplayName(activePhoto)}
                    </p>
                  </div>
                </header>

                <div className="album-viewer-stage">
                  <PinchZoomViewer
                    src={sanitizeImageUrl(activePhoto.src)}
                    alt={photoTitle(activePhoto)}
                    itemKey={activePhoto.id}
                    rotationDeg={editRot}
                    flipH={editFlipH}
                    cssFilter={activeCssFilter}
                    compact={editOpen || showInfoSheet}
                    onDismiss={dismissPhotoLayer}
                    onNext={() => stepPhoto(1)}
                    onPrev={() => stepPhoto(-1)}
                    onDoubleTapAction={() => {
                      if (!editOpen && !activePhoto.liked) onToggleLike?.(activePhoto);
                    }}
                    onLongPressAction={() => {
                      if (!editOpen) setShowInfoSheet((value) => !value);
                    }}
                  />
                </div>

                <AnimatePresence>
                  {showInfoSheet && !editOpen && (
                    <motion.section
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 12 }}
                      className="album-photo-details"
                      aria-label="Photo information"
                    >
                      <h3>Photo details</h3>
                      <dl>
                        <div>
                          <dt><UserCircle size={18} aria-hidden="true" /> Uploaded by</dt>
                          <dd>{getUploaderDisplayName(activePhoto)}</dd>
                        </div>
                        <div>
                          <dt><CloudCheck size={18} aria-hidden="true" /> Storage</dt>
                          <dd>{activePhoto.cloudinaryPublicId ? 'Synced with cloud' : 'Stored locally'}</dd>
                        </div>
                        {(activePhoto.width && activePhoto.height) || formatFileSize(activePhoto.bytes) ? (
                          <div>
                            <dt><ImageIcon size={18} aria-hidden="true" /> Image size</dt>
                            <dd>{[
                              activePhoto.width && activePhoto.height ? `${activePhoto.width} × ${activePhoto.height}` : '',
                              formatFileSize(activePhoto.bytes)
                            ].filter(Boolean).join(' · ')}</dd>
                          </div>
                        ) : null}
                        {activePhoto.filterLabel && (
                          <div>
                            <dt><Sparkle size={18} aria-hidden="true" /> Filter</dt>
                            <dd>{activePhoto.filterLabel}</dd>
                          </div>
                        )}
                      </dl>
                    </motion.section>
                  )}
                </AnimatePresence>

                {!editOpen && (
                  <footer className="album-viewer-footer">
                    {!showInfoSheet && viewerPhotos.length > 1 && (
                      <div className="album-filmstrip" aria-label="Browse album photos">
                        <button className="album-filmstep" type="button" aria-label="Previous photo" onClick={() => stepPhoto(-1)}>
                          <CaretLeft size={19} />
                        </button>
                        <div className="album-filmstrip-list no-scrollbar">
                          {viewerPhotos.map((photo) => {
                            const src = sanitizeImageUrl(photo.src);
                            return (
                              <button
                                key={photo.id}
                                type="button"
                                onClick={() => {
                                  haptic?.(4);
                                  setLightboxId(photo.id);
                                }}
                                aria-label={photoTitle(photo)}
                                aria-current={photo.id === activePhoto.id ? 'true' : undefined}
                              >
                                {src && <img src={getCloudinaryThumbUrl(src, 96)} alt="" loading="lazy" />}
                              </button>
                            );
                          })}
                        </div>
                        <button className="album-filmstep" type="button" aria-label="Next photo" onClick={() => stepPhoto(1)}>
                          <CaretRight size={19} />
                        </button>
                      </div>
                    )}
                    <div className="album-viewer-tools" role="group" aria-label="Photo actions">
                      <button type="button" disabled={downloadingId === activePhoto.id} onClick={() => handleDownloadPhoto(activePhoto)} aria-label="Save HD photo">
                        {downloadingId === activePhoto.id ? <CircleNotch size={21} className="animate-spin" /> : <DownloadSimple size={21} />}
                        <span>Save HD</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleLike?.(activePhoto)}
                        aria-label={activePhoto.liked ? 'Unfavorite photo' : 'Favorite photo'}
                        aria-pressed={Boolean(activePhoto.liked)}
                      >
                        <Heart size={21} weight={activePhoto.liked ? 'fill' : 'regular'} />
                        <span>Favorite</span>
                      </button>
                      <button type="button" onClick={() => {
                        haptic?.(6);
                        setShowInfoSheet(false);
                        setEditOpen(true);
                      }} aria-label="Edit photo">
                        <PencilSimple size={21} />
                        <span>Edit</span>
                      </button>
                      <button type="button" onClick={() => {
                        haptic?.(6);
                        setShowInfoSheet((value) => !value);
                      }} aria-label="Photo details" aria-expanded={showInfoSheet}>
                        <Info size={21} weight={showInfoSheet ? 'fill' : 'regular'} />
                        <span>Details</span>
                      </button>
                      {activePhoto.isCustom && (
                        <button type="button" onClick={() => setConfirmDeletePhoto(activePhoto)} aria-label="Delete photo">
                          <Trash size={21} />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </footer>
                )}

                {/* MODE 3: Native Photo Editor Footer (Crop/Rotate / Adjust / Filter / Caption + Cancel / Save) */}
                {editOpen && (
                  <div
                    className="album-editor shrink-0 overflow-y-auto px-4 pt-3"
                    style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 14px)' }}
                  >
                    {/* Active Tool Sub-panel */}
                    <div className="mx-auto mb-3 max-w-md">
                      {editTool === 'crop' && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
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
                                  aria-label={cfg.label}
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
                          aria-label="Photo caption"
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
                            aria-pressed={active}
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
