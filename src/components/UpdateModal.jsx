import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowSquareOut,
  CheckCircle,
  DownloadSimple,
  Sparkle,
  X
} from '@phosphor-icons/react';
import {
  CURRENT_APP_BUILD,
  CURRENT_APP_VERSION,
  GITHUB_RELEASES_LATEST_PAGE,
  isNativeAppPlatform
} from '../utils/appUpdater.js';

export default function UpdateModal({
  open,
  updateInfo,
  autoUpdate,
  onUpdateNow,
  onLater,
  haptic
}) {
  const isNative = isNativeAppPlatform();
  const [applying, setApplying] = useState(false);
  const [countdown, setCountdown] = useState(autoUpdate && !isNative ? 5 : null);

  useEffect(() => {
    if (!open) {
      setApplying(false);
      setCountdown(null);
      return undefined;
    }
    if (!autoUpdate || isNative || applying) {
      setCountdown(null);
      return undefined;
    }
    setCountdown(5);
    const id = setInterval(() => {
      setCountdown((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => clearInterval(id);
  }, [open, autoUpdate, isNative, applying]);

  useEffect(() => {
    if (open && autoUpdate && !isNative && !applying && countdown === 0) {
      setApplying(true);
      onUpdateNow?.();
    }
  }, [open, autoUpdate, isNative, applying, countdown, onUpdateNow]);

  const handleApplyClick = async () => {
    haptic?.(10);
    setApplying(true);
    setCountdown(null);
    await onUpdateNow?.();
    if (isNative) {
      setApplying(false);
    }
  };

  const nextVersionLabel = updateInfo?.version
    ? `v${String(updateInfo.version).replace(/^v/i, '')}`
    : 'Latest';
  const currentVersionLabel = `v${CURRENT_APP_VERSION}`;
  const notes =
    updateInfo?.notes ||
    'Performance boosts, smoother UI, and seamless compatibility with earlier app versions.';
  const hasApkDownload = isNative && Boolean(updateInfo?.apkUrl || updateInfo?.webUrl || GITHUB_RELEASES_LATEST_PAGE);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            haptic?.(5);
            onLater?.();
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 md:items-center"
        >
          <motion.section
            initial={{ y: 36, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-modal-title"
            className="app-card-strong relative w-full max-w-md p-5.5 text-[var(--text-primary)]"
          >
            <button
              type="button"
              onClick={() => {
                haptic?.(5);
                onLater?.();
              }}
              aria-label="Remind me later"
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)] active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3.5 flex items-center gap-3 pr-8">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)]/16 text-[var(--accent)]">
                <Sparkle className="h-5.5 w-5.5" weight="fill" />
              </span>
              <div className="min-w-0">
                <h2
                  id="update-modal-title"
                  className="font-editorial m-0 text-[20px] font-medium italic text-[var(--text-primary)]"
                >
                  Update available
                </h2>
                <div className="font-mono-num mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                  <span className="rounded-full bg-[var(--surface-well)] px-2 py-0.5 text-[var(--text-muted)]">
                    {currentVersionLabel} (#{CURRENT_APP_BUILD})
                  </span>
                  <span className="text-[var(--text-muted)]">→</span>
                  <span className="rounded-full bg-[var(--accent)]/18 px-2 py-0.5 text-[var(--accent)]">
                    {nextVersionLabel}
                    {updateInfo?.build ? ` (#${updateInfo.build})` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="app-well mb-3 p-3.5 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
              {notes}
            </div>

            <div className="mb-4 space-y-2">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11.5px] font-medium text-emerald-500">
                <CheckCircle className="h-4 w-4 shrink-0" weight="fill" />
                <span>Your old version stays compatible and keeps syncing smoothly.</span>
              </div>
              {isNative && (
                <p className="m-0 px-1 text-[11px] leading-snug text-[var(--text-muted)]">
                  If Android&apos;s Advanced Protection blocks direct APK downloads, disable it in Security settings, install via ADB/USB, or open the web app in Chrome → Install app.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={applying}
                onClick={handleApplyClick}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-[0.985] disabled:opacity-65"
              >
                {hasApkDownload ? (
                  <ArrowSquareOut className="h-4 w-4" weight="bold" />
                ) : (
                  <DownloadSimple className="h-4 w-4" weight="bold" />
                )}
                <span>
                  {applying
                    ? 'Updating…'
                    : isNative
                      ? hasApkDownload
                        ? 'Download & install update'
                        : 'Open latest version info'
                      : countdown !== null
                        ? `Auto-updating in ${countdown}s · Update now`
                        : 'Update & reload now'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  haptic?.(5);
                  setCountdown(null);
                  onLater?.();
                }}
                className="app-well flex h-10 w-full items-center justify-center text-[12.5px] font-medium text-[var(--text-muted)] active:scale-[0.985]"
              >
                {countdown !== null ? 'Cancel auto-update · Keep using current version' : 'Update later'}
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
