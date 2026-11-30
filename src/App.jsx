import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Pause, Play, Plus, Trash2, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import PortraitCanvas from './components/PortraitCanvas.jsx';
import { BUILT_IN_PORTRAITS, ROMANTIC_LINES } from './data/portraits.js';
import { getIstStatus } from './utils/istTime.js';
import {
  compressImageForCache,
  deletePortraitFromCache,
  loadCachedPortraits,
  loadImage,
  savePortraitToCache
} from './utils/imageCache.js';

const MOTIONS = [
  { id: 'breathe', label: 'Breathe' },
  { id: 'shimmer', label: 'Wave' },
  { id: 'particles', label: 'Drift' },
  { id: 'rain', label: 'Rain' }
];

const MODES = [
  { id: 'phrase', label: 'i love you' },
  { id: 'emoji', label: 'Emojis' }
];

const haptic = (ms = 8) => {
  if (navigator.vibrate) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported environments
    }
  }
};

export default function App() {
  const canvasApiRef = useRef(null);
  const dayWrapRef = useRef(null);
  const swipeStartRef = useRef({ x: 0, y: 0 });
  const confettiFiredRef = useRef(null);

  const [portraits, setPortraits] = useState([]);
  const [ready, setReady] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [motionMode, setMotionMode] = useState('breathe');
  const [renderMode, setRenderMode] = useState('phrase');
  const [autoMorph, setAutoMorph] = useState(true);
  const [lineIndex, setLineIndex] = useState(() => Math.floor(Math.random() * ROMANTIC_LINES.length));
  const [istStatus, setIstStatus] = useState(() => getIstStatus());
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [dismissedMilestoneKey, setDismissedMilestoneKey] = useState(null);

  // Load built-in + IndexedDB cached custom portraits
  useEffect(() => {
    let alive = true;
    (async () => {
      const builtIn = await Promise.all(
        BUILT_IN_PORTRAITS.map(async (p) => {
          const img = await loadImage(p.file);
          return { ...p, src: p.file, img, isCustom: false };
        })
      );

      const cachedRaw = await loadCachedPortraits();
      const cached = [];
      for (const item of cachedRaw) {
        try {
          const img = await loadImage(item.src);
          cached.push({
            id: item.id,
            label: item.label || ROMANTIC_LINES[0],
            src: item.src,
            img,
            isCustom: true,
            focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
          });
        } catch {
          // Skip corrupted entries
        }
      }

      if (!alive) return;
      setPortraits([...builtIn, ...cached]);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Live IST counter (updates every second)
  useEffect(() => {
    const id = setInterval(() => {
      setIstStatus(getIstStatus());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Random romantic line rotation (every 4.5s, under 5s max)
  useEffect(() => {
    const id = setInterval(() => {
      setLineIndex((prev) => {
        if (ROMANTIC_LINES.length <= 1) return 0;
        let next = Math.floor(Math.random() * ROMANTIC_LINES.length);
        if (next === prev) next = (next + 1) % ROMANTIC_LINES.length;
        return next;
      });
    }, 4500);
    return () => clearInterval(id);
  }, []);

  // Gentle confetti burst once per milestone day
  useEffect(() => {
    const m = istStatus.milestone;
    if (m && confettiFiredRef.current !== m.key) {
      confettiFiredRef.current = m.key;
      confetti({
        particleCount: 45,
        spread: 65,
        origin: { y: 0.25 },
        colors: ['#eab6aa', '#ffffff', '#f48fb1', '#ffd6cc']
      });
    }
  }, [istStatus.milestone]);

  // Close Propose Day popover on outside tap
  useEffect(() => {
    if (!popoverOpen) return undefined;
    const onDown = (e) => {
      if (dayWrapRef.current && !dayWrapRef.current.contains(e.target)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [popoverOpen]);

  const handleAutoAdvance = useCallback(() => {
    setCurrentIndex((prev) => (portraits.length ? (prev + 1) % portraits.length : 0));
  }, [portraits.length]);

  const activePortrait = portraits[currentIndex];
  const milestone = istStatus.milestone;
  const showMilestoneBanner = Boolean(milestone && dismissedMilestoneKey !== milestone.key);

  const handleSave = async () => {
    haptic(10);
    const filename = `iloveyou-${activePortrait ? activePortrait.id : 'portrait'}.png`;
    if (navigator.canShare && canvasApiRef.current) {
      try {
        const blob = await canvasApiRef.current.toBlob();
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'I Love You' });
            return;
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const url = canvasApiRef.current?.toDataURL();
    if (!url) return;
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
  };

  const handleRemoveCustom = async () => {
    if (!activePortrait?.isCustom) return;
    haptic(10);
    await deletePortraitFromCache(activePortrait.id);
    setPortraits((prev) => {
      const next = prev.filter((p) => p.id !== activePortrait.id);
      setCurrentIndex((idx) => Math.max(0, Math.min(idx, next.length - 1)));
      return next;
    });
  };

  const handleAddFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    haptic(10);
    const added = [];
    for (const file of files) {
      try {
        const { src, img } = await compressImageForCache(file);
        const record = {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: ROMANTIC_LINES[Math.floor(Math.random() * ROMANTIC_LINES.length)],
          src,
          createdAt: Date.now()
        };
        await savePortraitToCache(record);
        added.push({
          ...record,
          img,
          isCustom: true,
          focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        });
      } catch (err) {
        console.error('Failed to cache custom image', err);
      }
    }
    if (added.length) {
      setPortraits((prev) => {
        const firstNew = prev.length;
        setCurrentIndex(firstNew);
        return [...prev, ...added];
      });
    }
  };

  return (
    <main
      className={`fixed inset-0 bg-black overflow-hidden transition-opacity duration-500 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <PortraitCanvas
        ref={canvasApiRef}
        portraits={portraits}
        currentIndex={currentIndex}
        motion={motionMode}
        renderMode={renderMode}
        autoMorph={autoMorph}
        onAutoAdvance={handleAutoAdvance}
      />

      {/* Sticky Top Header */}
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-10 flex justify-center bg-gradient-to-b from-black/95 via-black/70 to-transparent px-3.5 pb-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
      >
        <div className="grid w-full max-w-[460px] grid-cols-[1fr_auto_1fr] items-start gap-2.5">
          {/* Left: Play / Pause */}
          <div className="pointer-events-auto flex items-center justify-self-start pt-0.5">
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={() => {
                haptic(8);
                setAutoMorph((v) => !v);
              }}
              title={autoMorph ? 'Pause auto-cycle' : 'Play auto-cycle'}
              aria-label="Toggle auto-cycle"
              className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border transition-colors ${
                autoMorph
                  ? 'border-white bg-white text-[#0b0b0e]'
                  : 'border-white/15 bg-white/10 text-white/90'
              }`}
            >
              {autoMorph ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current pl-0.5" />}
            </motion.button>
          </div>

          {/* Center: Rotating Romantic Line + Day Badge + Milestone Card */}
          <div className="flex min-w-0 flex-col items-center gap-1.5">
            <div className="flex min-h-[20px] items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.span
                  key={lineIndex}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.28 }}
                  className="font-editorial max-w-[235px] text-center text-[14.5px] font-medium italic leading-snug text-white/95"
                >
                  {ROMANTIC_LINES[lineIndex]}
                </motion.span>
              </AnimatePresence>
            </div>

            <div
              ref={dayWrapRef}
              className="pointer-events-auto relative inline-flex flex-col items-center"
              onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setPopoverOpen(true)}
              onMouseLeave={() => window.matchMedia('(hover: hover)').matches && setPopoverOpen(false)}
            >
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  haptic(6);
                  setPopoverOpen((o) => !o);
                }}
                aria-expanded={popoverOpen}
                aria-haspopup="dialog"
                className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium tracking-wider transition-colors ${
                  milestone || popoverOpen
                    ? 'border-white bg-white font-semibold text-[#0b0b0e]'
                    : 'border-white/15 bg-white/10 text-white/90'
                }`}
              >
                {istStatus.dayLabel}
              </motion.button>

              <AnimatePresence>
                {popoverOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    role="dialog"
                    aria-label="Propose Day Details"
                    className="absolute top-[calc(100%+9px)] left-1/2 z-30 w-[238px] -translate-x-1/2 rounded-[14px] bg-white px-4 py-3 text-center text-[#0b0b0e] shadow-[0_14px_36px_rgba(0,0,0,0.65)]"
                  >
                    <div className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[1px] bg-white" />
                    <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0b0b0e]/50">
                      Propose Day
                    </div>
                    <div className="mb-1.5 text-[15px] font-bold tracking-tight text-[#0b0b0e]">
                      18 November 2026
                    </div>
                    <div className="font-mono-num mb-1.5 rounded-[7px] bg-[#f9efed] px-2 py-1 text-[11px] font-medium text-[#8f473a]">
                      {istStatus.liveText}
                    </div>
                    <div className="text-[11px] italic text-[#0b0b0e]/60">
                      {milestone ? milestone.line : 'Counting every moment since then'}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Milestone Card — visible ONLY on the 18th in IST */}
            <AnimatePresence>
              {showMilestoneBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  className="pointer-events-auto mt-1 flex w-[min(305px,80vw)] items-start justify-between gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left text-[#0b0b0e] shadow-[0_12px_30px_rgba(0,0,0,0.6)]"
                >
                  <div className="min-w-0">
                    <div className="mb-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#8f473a]">
                      {milestone.title}
                    </div>
                    <div className="font-editorial text-[12.5px] italic leading-snug text-[#0b0b0e]">
                      {milestone.line}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptic(6);
                      setDismissedMilestoneKey(milestone.key);
                    }}
                    aria-label="Dismiss reminder"
                    className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#0b0b0e]/10 text-[#0b0b0e]/70"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right: Delete custom + Share/Save */}
          <div className="pointer-events-auto flex items-center gap-1.5 justify-self-end pt-0.5">
            {activePortrait?.isCustom && (
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={handleRemoveCustom}
                title="Remove saved photo"
                aria-label="Remove saved photo"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90"
              >
                <Trash2 className="h-4 w-4" />
              </motion.button>
            )}
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={handleSave}
              title="Save or share snapshot"
              aria-label="Save snapshot"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90"
            >
              <Download className="h-4 w-4" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Crisp White Sticky Bottom Console */}
      <footer
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 pt-2"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 10px) + 10px)' }}
      >
        <div
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
          }}
          onTouchEnd={(e) => {
            if (e.changedTouches.length !== 1 || portraits.length < 2) return;
            const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
            const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              haptic(8);
              setCurrentIndex((prev) => (prev + (dx < 0 ? 1 : -1) + portraits.length) % portraits.length);
            }
          }}
          className="pointer-events-auto flex w-full max-w-[440px] flex-col gap-2.5 rounded-2xl border border-white/95 bg-white p-2.5 text-[#0b0b0e] shadow-[0_14px_36px_rgba(0,0,0,0.58)]"
        >
          {/* Portrait Thumbnails */}
          <div className="flex w-full flex-wrap items-center justify-center gap-2 px-0.5 py-0.5" role="tablist" aria-label="Portraits">
            {portraits.map((p, idx) => {
              const isActive = idx === currentIndex;
              return (
                <motion.button
                  key={p.id}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  animate={{ scale: isActive ? 1.07 : 1, opacity: isActive ? 1 : 0.56 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                  role="tab"
                  aria-label={p.label}
                  aria-selected={isActive}
                  onClick={() => {
                    haptic(6);
                    setCurrentIndex(idx);
                  }}
                  className={`h-10 w-10 max-[350px]:h-[34px] max-[350px]:w-[34px] shrink-0 overflow-hidden rounded-[9px] bg-[#ececef] ${
                    isActive
                      ? 'shadow-[0_0_0_2px_#0b0b0e,0_4px_10px_rgba(0,0,0,0.18)]'
                      : 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]'
                  }`}
                >
                  <img
                    src={p.src}
                    alt={p.label}
                    className="block h-full w-full object-cover"
                    style={p.thumbPos ? { objectPosition: p.thumbPos } : undefined}
                  />
                </motion.button>
              );
            })}
          </div>

          <div className="h-px w-full bg-black/8" aria-hidden="true" />

          {/* Motion Segmented Control */}
          <div className="grid grid-cols-4 rounded-[10px] bg-[#f0f0f4] p-[3px]" role="group" aria-label="Motion">
            {MOTIONS.map((m) => {
              const active = motionMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    haptic(6);
                    setMotionMode(m.id);
                  }}
                  className={`relative z-0 h-[30px] rounded-[7px] px-1 text-[12px] whitespace-nowrap transition-colors ${
                    active ? 'font-semibold text-[#0b0b0e]' : 'font-medium text-[#0b0b0e]/55'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="motion-pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-[7px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                    />
                  )}
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Mode Toggle + Make More */}
          <div className="grid w-full grid-cols-[1.15fr_1fr] gap-2">
            <div className="grid grid-cols-2 rounded-[10px] bg-[#f0f0f4] p-[3px]" role="group" aria-label="Portrait style">
              {MODES.map((m) => {
                const active = renderMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      haptic(8);
                      setRenderMode(m.id);
                    }}
                    className={`relative z-0 h-[29px] rounded-[7px] px-1.5 text-[11.5px] whitespace-nowrap transition-colors ${
                      active ? 'font-semibold text-[#0b0b0e]' : 'font-medium text-[#0b0b0e]/55'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mode-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-[7px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                      />
                    )}
                    {m.label}
                  </button>
                );
              })}
            </div>

            <motion.label
              whileTap={{ scale: 0.97 }}
              title="Add photos to create and save more living portraits"
              className="inline-flex h-[35px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#0b0b0e] px-2.5 text-[12px] font-semibold tracking-wide text-white whitespace-nowrap transition-colors active:bg-[#222228]"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.2]" />
              <span>Make More</span>
              <input type="file" accept="image/*" multiple hidden onChange={handleAddFiles} />
            </motion.label>
          </div>
        </div>
      </footer>
    </main>
  );
}
