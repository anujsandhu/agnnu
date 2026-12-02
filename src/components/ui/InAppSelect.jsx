import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { CaretDown, Check } from '@phosphor-icons/react';

/**
 * In-app bottom sheet option tray replacing native OS <select> pickers.
 */
export function InAppSelect({
  value,
  options = [],
  onChange,
  title = 'Choose an option',
  ariaLabel,
  className = 'h-10 px-3 text-[12px]',
  onHaptic
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  const current = options.find((opt) => opt.id === value) || options[0];

  const handleSelect = (nextId) => {
    onHaptic?.(8);
    if (nextId !== value) {
      onChange?.(nextId);
    }
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel || title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          onHaptic?.(6);
          setOpen(true);
        }}
        className={`app-input inline-flex items-center justify-between gap-2 font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer ${className}`}
      >
        <span className="truncate">{current?.label ?? ''}</span>
        <CaretDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" weight="bold" />
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {open && (
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[130] flex items-end justify-center bg-black/55"
              role="presentation"
            >
              <Motion.div
                initial={{ y: 40, opacity: 0.85 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 260 }}
                dragElastic={{ top: 0.04, bottom: 0.45 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 70 || info.velocity.y > 360) {
                    onHaptic?.(6);
                    setOpen(false);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="w-full max-w-md rounded-t-3xl border border-b-0 border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+18px)] shadow-[0_-18px_48px_rgba(0,0,0,0.45)]"
              >
                <div className="mx-auto mb-3 flex cursor-grab justify-center active:cursor-grabbing">
                  <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
                </div>
                <div className="mb-3 px-1">
                  <h3 className="m-0 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                    {title}
                  </h3>
                </div>

                <div role="listbox" aria-label={title} className="space-y-1.5">
                  {options.map((opt) => {
                    const selected = opt.id === value;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelect(opt.id)}
                        className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3" weight="bold" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Motion.div>
            </Motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}

export default InAppSelect;
