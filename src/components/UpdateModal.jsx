import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowSquareOut,
  CheckCircle,
  Sparkle
} from '@phosphor-icons/react';
import {
  CURRENT_APP_BUILD,
  CURRENT_APP_VERSION
} from '../utils/appUpdater.js';

export default function UpdateModal({
  open,
  updateInfo,
  onUpdateNow,
  onLater,
  haptic
}) {
  const [openingStore, setOpeningStore] = useState(false);

  const handleOpenStore = async () => {
    haptic?.(10);
    setOpeningStore(true);
    try {
      await onUpdateNow?.();
    } finally {
      setOpeningStore(false);
    }
  };

  const nextVersionLabel = updateInfo?.version
    ? `v${String(updateInfo.version).replace(/^v/i, '')}`
    : 'Latest';
  const currentVersionLabel = `v${CURRENT_APP_VERSION}`;
  const notes =
    updateInfo?.notes ||
    'Performance boosts, smoother UI, and seamless compatibility with earlier app versions.';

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
            drag="y"
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 70 || info.velocity.y > 360) {
                haptic?.(5);
                onLater?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-modal-title"
            className="app-card-strong relative w-full max-w-md px-5.5 pt-3 pb-5.5 text-[var(--text-primary)]"
          >
            <div className="mb-3 flex cursor-grab justify-center active:cursor-grabbing">
              <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
            </div>

            <div className="mb-3.5 flex items-center gap-3">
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

            <div
              className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2 text-[11.5px] font-medium"
              style={{
                border: '1px solid rgba(90, 192, 142, 0.25)',
                background: 'rgba(90, 192, 142, 0.1)',
                color: 'var(--status-success)'
              }}
            >
              <CheckCircle className="h-4 w-4 shrink-0" weight="fill" />
              <span>Your old version stays compatible and keeps syncing smoothly.</span>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={openingStore}
                onClick={handleOpenStore}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-[0.985] disabled:opacity-65"
              >
                <ArrowSquareOut className="h-4 w-4" weight="bold" />
                <span>{openingStore ? 'Opening Play Store…' : 'Update on Google Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  haptic?.(5);
                  onLater?.();
                }}
                className="app-well flex h-10 w-full items-center justify-center text-[12.5px] font-medium text-[var(--text-muted)] active:scale-[0.985]"
              >
                Update later
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
