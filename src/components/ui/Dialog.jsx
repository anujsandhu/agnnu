import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

/**
 * Accessible confirmation dialog matching Lovora editorial surfaces.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !busy) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <Motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => !busy && onCancel?.()}
          className="fixed inset-0 z-[120] flex items-center justify-center p-5 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <Motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            drag={!busy ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (!busy && (info.offset.y > 70 || info.velocity.y > 360)) {
                onCancel?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="app-card-strong w-full max-w-sm px-5 pt-3 pb-5 relative"
          >
            <div className="mb-3 flex cursor-grab justify-center active:cursor-grabbing">
              <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
            </div>

            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  background:
                    tone === 'danger'
                      ? 'rgba(224, 112, 124, 0.14)'
                      : 'var(--accent-tint)',
                  color:
                    tone === 'danger'
                      ? 'var(--status-danger)'
                      : 'var(--accent)'
                }}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-editorial text-[19px] font-semibold text-[var(--text-primary)] leading-snug">
                  {title}
                </h3>
                {description && (
                  <p className="type-body text-[var(--text-muted)] mt-1">
                    {description}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-5">
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                onClick={onCancel}
              >
                {cancelLabel}
              </Button>
              <Button
                variant={tone === 'danger' ? 'danger' : 'primary'}
                size="md"
                disabled={busy}
                onClick={onConfirm}
              >
                {busy ? 'Working…' : confirmLabel}
              </Button>
            </div>
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export default ConfirmDialog;
