import { useCallback, useEffect, useRef, useState } from 'react';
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
 * Full-screen in-app camera + direct gallery picker modal using live WebRTC viewfinder,
 * front/rear flip, instant snapshot preview, native camera fallback, and direct gallery upload.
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
  const [error, setError] = useState('');
  const [captured, setCaptured] = useState(null); // { url, file }

  const stopStream = useCallback(() => {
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
        setError('Live camera preview is unavailable here. Use Native Camera below.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1440 },
            height: { ideal: 1920 }
          },
          audio: false
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        console.warn('getUserMedia failed:', err);
        setError('Camera access needed. Allow camera permission or tap Native Camera below.');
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

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    haptic?.(14);

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');

    // Mirror selfie snaps so saved photo matches preview
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `anvesha-cam-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        stopStream();
        setCaptured({ url, file });
      },
      'image/jpeg',
      0.92
    );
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white"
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
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="text-center">
              <div className="font-editorial text-[16px] font-medium italic text-white">{title}</div>
              <div className="text-[10px] tracking-wider text-white/50 uppercase">
                {facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleFlip}
              aria-label="Switch front or rear camera"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white active:scale-95"
            >
              <ArrowsClockwise className="h-5 w-5" />
            </button>
          </div>

          {/* Live Viewfinder or Snapshot Preview */}
          <div className="relative mx-3 flex-1 overflow-hidden rounded-3xl border border-white/15 bg-[#0d0709]">
            {captured ? (
              <img
                src={captured.url}
                alt="Captured preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
                {starting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-[13px] text-white/75">
                    Starting camera...
                  </div>
                )}
                {error && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
                    <Camera className="h-9 w-9 text-[#eab6aa]" />
                    <p className="m-0 text-[13px] leading-relaxed text-white/85">{error}</p>
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-[12px] font-medium text-white"
                    >
                      <ArrowsClockwise className="h-3.5 w-3.5" />
                      <span>Retry Live Camera</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Shutter / Confirm Bar */}
          <div
            className="flex items-center justify-around px-6 pt-5"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 22px)' }}
          >
            {captured ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-[14px] font-semibold text-white active:scale-95"
                >
                  <ArrowCounterClockwise className="h-4 w-4" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#eab6aa] px-6 text-[14px] font-bold text-[#0b0b0e] shadow-lg active:scale-95"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>Use Photo</span>
                </button>
              </>
            ) : (
              <>
                <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[11.5px] font-medium text-white/90 active:scale-95">
                  <Camera className="h-3.5 w-3.5 text-[#eab6aa]" />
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
                  disabled={Boolean(error) || starting}
                  aria-label="Capture photo"
                  className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white/90 bg-white/15 p-1 transition-transform active:scale-90 disabled:opacity-40"
                >
                  <span className="h-full w-full rounded-full bg-white" />
                </button>

                <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-[11.5px] font-medium text-white/90 active:scale-95">
                  <Images className="h-3.5 w-3.5 text-[#eab6aa]" />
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
    </AnimatePresence>
  );
}
