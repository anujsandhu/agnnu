import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowsClockwise, WifiSlash } from '@phosphor-icons/react';

export default function OfflineModal({
  open,
  featureMessage = '',
  onRetry,
  onDismiss,
  haptic
}) {
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const handleRetry = async () => {
    haptic?.(10);
    setChecking(true);
    setStatusMsg('');
    try {
      const ok = await onRetry?.();
      if (!ok) {
        setStatusMsg('Still offline — check Wi-Fi or mobile data');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            if (onDismiss) {
              haptic?.(6);
              onDismiss();
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0D0B0D]/80 p-4 backdrop-blur-sm"
        >
          <motion.section
            initial={{ scale: 0.94, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            drag={onDismiss ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (onDismiss && (info.offset.y > 70 || info.velocity.y > 360)) {
                haptic?.(6);
                onDismiss();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="offline-modal-title"
            className="app-card-strong relative w-full max-w-sm px-6 pt-3 pb-6 text-center text-[var(--text-primary)]"
          >
            {onDismiss && (
              <div className="mb-3.5 flex cursor-grab justify-center active:cursor-grabbing">
                <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
              </div>
            )}

            <div
              className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl text-[var(--accent)]"
              style={{ background: 'var(--accent-tint)' }}
            >
              <WifiSlash className="h-7 w-7" weight="duotone" />
            </div>

            <h2
              id="offline-modal-title"
              className="font-editorial m-0 text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]"
            >
              Turn on your internet
            </h2>
            <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-[var(--text-muted)]">
              {featureMessage ||
                'Connect Wi-Fi or mobile data to sync partner updates and cloud albums.'}
            </p>

            {statusMsg && (
              <div
                className="mt-3 rounded-xl px-3 py-2 text-[12px] font-medium"
                style={{
                  border: '1px solid rgba(224, 112, 124, 0.25)',
                  background: 'rgba(224, 112, 124, 0.12)',
                  color: 'var(--status-danger)'
                }}
              >
                {statusMsg}
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={checking}
                onClick={handleRetry}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-[0.985] disabled:opacity-65"
              >
                <ArrowsClockwise className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} weight="bold" />
                <span>{checking ? 'Checking connection…' : 'Try again'}</span>
              </button>

              {onDismiss && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(5);
                    onDismiss();
                  }}
                  className="app-well flex h-10 w-full items-center justify-center text-[12.5px] font-medium text-[var(--text-muted)] active:scale-[0.985]"
                >
                  Stay in offline mode
                </button>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
