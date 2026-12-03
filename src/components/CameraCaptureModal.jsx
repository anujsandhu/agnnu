import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Camera,
  Check,
  Images,
  Sparkle,
  X
} from '@phosphor-icons/react';
import {
  BEAUTY_FILTERS,
  BEAUTY_INTENSITIES,
  getBeautyFilterById,
  getBeautyPreviewStyle,
  renderStyledPhotoFile
} from '../utils/photoFilters.js';

/**
 * Full-screen portal camera + Snapchat-style beauty filter & gallery picker modal
 * capturing crisp high-resolution photos on both native Android WebView and desktop browsers.
 */
export default function CameraCaptureModal({
  open,
  title = 'Click Photo',
  allowMultiple = false,
  onClose,
  onCapture,
  onSelectFiles,
  haptic
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [facingMode, setFacingMode] = useState('user');
  const [starting, setStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [error, setError] = useState('');
  // captured: { rawUrl, rawSourceFile?, rawWidth, rawHeight, isGallery? }
  const [captured, setCaptured] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [processingConfirm, setProcessingConfirm] = useState(false);

  // Snapchat-style beauty filter controls (live + post-capture adjustable!)
  const [filterId, setFilterId] = useState('soft_skin');
  const [beautyLevelIdx, setBeautyLevelIdx] = useState(2); // 0: Off, 1: Soft, 2: Glow, 3: Max

  const activeFilter = useMemo(() => getBeautyFilterById(filterId), [filterId]);
  const activeBeauty = BEAUTY_INTENSITIES[beautyLevelIdx] || BEAUTY_INTENSITIES[2];
  const previewStyle = useMemo(
    () => getBeautyPreviewStyle(filterId, activeBeauty.factor),
    [filterId, activeBeauty.factor]
  );

  const stopStream = useCallback(() => {
    setVideoReady(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode) => {
      stopStream();
      setError('');
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setError('Live camera preview is unavailable here. Use System Cam or Gallery below.');
        return;
      }

      try {
        // Request crisp high-resolution 4:3 sensor stream so captures preserve HD detail
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 2560 },
            height: { ideal: 1920 }
          },
          audio: false
        });
        streamRef.current = stream;

        const [track] = stream.getVideoTracks();
        if (track?.getCapabilities && track?.applyConstraints) {
          try {
            const caps = track.getCapabilities();
            if (caps?.zoom) {
              const normalZoom = caps.zoom.min <= 1 && caps.zoom.max >= 1 ? 1 : caps.zoom.min;
              await track.applyConstraints({ advanced: [{ zoom: normalZoom }] });
            }
          } catch {
            // Optional zoom reset
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          if (videoRef.current.videoWidth > 0) {
            setVideoReady(true);
          }
        }
      } catch (err) {
        console.warn('getUserMedia failed:', err);
        setError('Camera access needed. Allow permission or use System Cam / Gallery below.');
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      if (captured?.rawUrl) URL.revokeObjectURL(captured.rawUrl);
      setCaptured(null);
      setError('');
      return undefined;
    }
    if (!captured) {
      startCamera(facingMode);
    }
    return () => stopStream();
  }, [open, facingMode, captured, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      if (captured?.rawUrl) URL.revokeObjectURL(captured.rawUrl);
    };
  }, [captured]);

  const handleFlip = () => {
    haptic?.(8);
    if (captured?.rawUrl) {
      URL.revokeObjectURL(captured.rawUrl);
      setCaptured(null);
    }
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1440;
    if (!vw || !vh) return;

    haptic?.(14);
    setCapturing(true);
    try {
      // Save un-filtered HD base frame so user can still switch beauty filters in preview before confirming
      const { file } = await renderStyledPhotoFile(video, {
        sourceWidth: vw,
        sourceHeight: vh,
        mirror: facingMode === 'user',
        filterId: 'natural',
        beautyFactor: 0,
        maxDim: 2560,
        quality: 0.96,
        fileName: `agnnu-cam-${Date.now()}.jpg`
      });
      const rawUrl = URL.createObjectURL(file);
      stopStream();
      setCaptured({
        rawUrl,
        rawSourceFile: file,
        rawWidth: vw,
        rawHeight: vh,
        isGallery: false
      });
    } finally {
      setCapturing(false);
    }
  };

  const loadImageElementFromUrl = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

  const applyActiveFilterToFile = async (sourceFile) => {
    const noFilterApplied = filterId === 'natural' && activeBeauty.factor === 0;
    if (noFilterApplied) {
      return {
        file: sourceFile,
        filterLabel: ''
      };
    }
    const objUrl = URL.createObjectURL(sourceFile);
    try {
      const img = await loadImageElementFromUrl(objUrl);
      const styled = await renderStyledPhotoFile(img, {
        sourceWidth: img.naturalWidth || img.width,
        sourceHeight: img.naturalHeight || img.height,
        mirror: false,
        filterId,
        beautyFactor: activeBeauty.factor,
        maxDim: 2560,
        quality: 0.96,
        fileName: sourceFile.name || `agnnu-${Date.now()}.jpg`
      });
      return { file: styled.file, filterLabel: styled.filterLabel };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const handleNativeFallback = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    haptic?.(10);
    stopStream();
    const rawUrl = URL.createObjectURL(file);
    setCaptured({ rawUrl, rawSourceFile: file, isGallery: true });
  };

  const handleGalleryDirect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    haptic?.(10);
    stopStream();

    // If user picked 1 photo, open it inside the beauty-filter studio preview!
    if (files.length === 1) {
      const rawUrl = URL.createObjectURL(files[0]);
      setCaptured({ rawUrl, rawSourceFile: files[0], isGallery: true });
      return;
    }

    setProcessingConfirm(true);
    try {
      const styledItems = await Promise.all(files.map((f) => applyActiveFilterToFile(f)));
      onClose();
      if (onSelectFiles) {
        await onSelectFiles(
          styledItems.map((s) => s.file),
          { filterLabel: filterId === 'natural' && activeBeauty.factor === 0 ? '' : activeFilter.label }
        );
      } else if (onCapture && styledItems[0]) {
        await onCapture(styledItems[0].file, { filterLabel: styledItems[0].filterLabel });
      }
    } finally {
      setProcessingConfirm(false);
    }
  };

  const handleRetake = () => {
    haptic?.(6);
    if (captured?.rawUrl) URL.revokeObjectURL(captured.rawUrl);
    setCaptured(null);
  };

  const handleConfirm = async () => {
    if (!captured?.rawSourceFile || processingConfirm) return;
    haptic?.(10);
    setProcessingConfirm(true);
    try {
      const styled = await applyActiveFilterToFile(captured.rawSourceFile);
      onClose();
      if (onCapture) {
        await onCapture(styled.file, { filterLabel: styled.filterLabel });
      } else if (onSelectFiles) {
        await onSelectFiles([styled.file], { filterLabel: styled.filterLabel });
      }
    } finally {
      setProcessingConfirm(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[120] flex flex-col bg-[#080608] text-[#F6F1EE]"
        >
          {/* Top Camera Controls */}
          <div
            className="flex items-center justify-between px-4 pb-2.5"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
          >
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                onClose();
              }}
              aria-label="Close camera"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white active:scale-95 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="text-center">
              <div className="font-editorial text-[17px] font-medium italic text-[#F6F1EE]">{title}</div>
              <div className="text-[10px] tracking-wider text-white/60 uppercase">
                {captured ? `${activeFilter.label} · HD` : facingMode === 'user' ? 'Front · HD · 1x' : 'Rear · HD · 1x'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleFlip}
              aria-label="Switch front or rear camera"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white active:scale-95 cursor-pointer"
            >
              <ArrowsClockwise className="h-5 w-5" />
            </button>
          </div>

          {/* Uncropped Normal-FOV HD Viewfinder with Live Snapchat-Style Beauty Preview */}
          <div className="relative mx-3 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black">
            {captured ? (
              <div className="relative flex h-full w-full items-center justify-center">
                <img
                  src={captured.rawUrl}
                  alt="Captured preview"
                  className="h-full w-full object-contain transition-[filter] duration-150"
                  style={{ filter: previewStyle.filter }}
                />
                {previewStyle.softnessOpacity > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, rgba(255,244,238,0.65), transparent 72%)',
                      mixBlendMode: 'soft-light',
                      opacity: previewStyle.softnessOpacity * 1.4
                    }}
                  />
                )}
                {previewStyle.tintColor && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: previewStyle.tintColor }}
                  />
                )}
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => setVideoReady(true)}
                  onPlaying={() => setVideoReady(true)}
                  className={`h-full w-full object-contain transition-[filter] duration-150 ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                  style={{ filter: previewStyle.filter }}
                />
                {previewStyle.softnessOpacity > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, rgba(255,244,238,0.65), transparent 72%)',
                      mixBlendMode: 'soft-light',
                      opacity: previewStyle.softnessOpacity * 1.4
                    }}
                  />
                )}
                {previewStyle.tintColor && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: previewStyle.tintColor }}
                  />
                )}
                {starting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-[13px] text-white/75">
                    Starting HD camera…
                  </div>
                )}
                {error && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
                    <Camera className="h-9 w-9 text-[#D98A99]" />
                    <p className="m-0 text-[13px] leading-relaxed text-white/85">{error}</p>
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-[12px] font-medium text-white cursor-pointer"
                    >
                      <ArrowsClockwise className="h-3.5 w-3.5" />
                      <span>Retry Live Camera</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Beauty Softness Level Pill inside viewfinder top-right */}
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                setBeautyLevelIdx((prev) => (prev + 1) % BEAUTY_INTENSITIES.length);
              }}
              aria-label="Cycle skin beauty smoothness"
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white active:scale-95 cursor-pointer"
            >
              <Sparkle className="h-3.5 w-3.5 text-[#F6B2BE]" weight="fill" />
              <span>Beauty: {activeBeauty.label}</span>
            </button>
          </div>

          {/* Snapchat-Style Filter Lens Strip */}
          <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto px-4 pt-3 pb-1">
            {BEAUTY_FILTERS.map((preset) => {
              const selected = preset.id === filterId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    haptic?.(5);
                    setFilterId(preset.id);
                  }}
                  className="flex shrink-0 flex-col items-center gap-1 cursor-pointer"
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition-transform ${
                      selected ? 'scale-105 border-[#D98A99] ring-2 ring-[#D98A99]/40' : 'border-white/25 opacity-80'
                    }`}
                    style={{ background: preset.swatch }}
                  >
                    {selected && <Sparkle className="h-4 w-4 text-[#180D11]" weight="fill" />}
                  </span>
                  <span
                    className={`text-[10px] font-medium whitespace-nowrap ${
                      selected ? 'text-[#F6B2BE]' : 'text-white/65'
                    }`}
                  >
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Clear Shutter / Confirm Bar above Safe Area */}
          <div
            className="flex items-center justify-around px-6 pt-3"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 20px)' }}
          >
            {captured ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={processingConfirm}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-[14px] font-semibold text-white active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <ArrowCounterClockwise className="h-4 w-4" />
                  <span>{captured.isGallery ? 'Cancel' : 'Retake'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={processingConfirm}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#D98A99] px-6 text-[14px] font-bold text-[#180D11] shadow-lg active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>{processingConfirm ? 'Saving HD…' : 'Use HD Photo'}</span>
                </button>
              </>
            ) : (
              <>
                <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[11.5px] font-medium text-white/90 active:scale-95">
                  <Camera className="h-3.5 w-3.5 text-[#D98A99]" />
                  <span>System Cam</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture={facingMode === 'user' ? 'user' : 'environment'}
                    hidden
                    onChange={handleNativeFallback}
                  />
                </label>

                <button
                  type="button"
                  onClick={handleSnap}
                  disabled={Boolean(error) || starting || capturing || !videoReady}
                  aria-label="Capture photo"
                  className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white/95 bg-white/15 p-1 transition-transform active:scale-90 disabled:opacity-40 cursor-pointer"
                >
                  <span className="h-full w-full rounded-full bg-white" />
                </button>

                <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[11.5px] font-medium text-white/90 active:scale-95">
                  <Images className="h-3.5 w-3.5 text-[#D98A99]" />
                  <span>Gallery</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple={allowMultiple}
                    hidden
                    onChange={handleGalleryDirect}
                  />
                </label>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
