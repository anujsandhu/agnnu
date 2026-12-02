import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Camera,
  Check,
  Images,
  X
} from '@phosphor-icons/react';

/**
 * Full-screen portal camera + gallery picker modal rendered on document.body
 * so tab transitions never trap it underneath the bottom navigation dock.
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
  const [captured, setCaptured] = useState(null); // { url, file }
  const [capturing, setCapturing] = useState(false);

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
        setError('Live camera preview is unavailable here. Use System Cam below.');
        return;
      }

      try {
        // Request uncropped standard 4:3 sensor resolution so Android WebView uses natural 1x FOV
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 }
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
        setError('Camera access needed. Allow camera permission or tap System Cam below.');
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      if (captured?.url) URL.revokeObjectURL(captured.url);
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
      if (captured?.url) URL.revokeObjectURL(captured.url);
    };
  }, [captured]);

  const handleFlip = () => {
    haptic?.(8);
    if (captured?.url) {
      URL.revokeObjectURL(captured.url);
      setCaptured(null);
    }
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 960;
    if (!vw || !vh) return;

    haptic?.(14);
    setCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Mirror selfie snaps so saved photo matches preview
      if (facingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      let blob = await new Promise((resolve) => {
        if (canvas.toBlob) {
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
        } else {
          resolve(null);
        }
      });

      if (!blob) {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const res = await fetch(dataUrl);
        blob = await res.blob();
      }
      if (!blob) return;

      const file = new File([blob], `agnnu-cam-${Date.now()}.jpg`, { type: 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      stopStream();
      setCaptured({ url, file });
    } finally {
      setCapturing(false);
    }
  };

  const handleNativeFallback = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    haptic?.(10);
    stopStream();
    onClose();
    if (onCapture) {
      await onCapture(file);
    }
  };

  const handleGalleryDirect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    haptic?.(10);
    stopStream();
    onClose();
    if (onSelectFiles) {
      await onSelectFiles(files);
    } else if (onCapture) {
      await onCapture(files[0]);
    }
  };

  const handleRetake = () => {
    haptic?.(6);
    if (captured?.url) URL.revokeObjectURL(captured.url);
    setCaptured(null);
  };

  const handleConfirm = async () => {
    if (!captured?.file) return;
    haptic?.(10);
    const file = captured.file;
    onClose();
    await onCapture(file);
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
            className="flex items-center justify-between px-4 pb-3"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }}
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
              <div className="text-[10px] tracking-wider text-white/50 uppercase">
                {facingMode === 'user' ? 'Front Camera · 1x' : 'Rear Camera · 1x'}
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

          {/* Uncropped Normal-FOV Viewfinder */}
          <div className="relative mx-3 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black">
            {captured ? (
              <img
                src={captured.url}
                alt="Captured preview"
                className="h-full w-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => setVideoReady(true)}
                  onPlaying={() => setVideoReady(true)}
                  className={`h-full w-full object-contain ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
                {starting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-[13px] text-white/75">
                    Starting camera…
                  </div>
                )}
                {error && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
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
          </div>

          {/* Clear Shutter / Confirm Bar above Safe Area */}
          <div
            className="flex items-center justify-around px-6 pt-5"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 22px)' }}
          >
            {captured ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-[14px] font-semibold text-white active:scale-95 cursor-pointer"
                >
                  <ArrowCounterClockwise className="h-4 w-4" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#D98A99] px-6 text-[14px] font-bold text-[#180D11] shadow-lg active:scale-95 cursor-pointer"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>Use Photo</span>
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
