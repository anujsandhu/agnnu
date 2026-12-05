import { useRef, useState } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';
import { BottomSheet } from './BottomSheet';

export function InAppSelect({
  value,
  options = [],
  onChange,
  title = 'Choose an option',
  ariaLabel,
  className = 'h-10 px-3 text-[12px]',
  panelClassName = '',
  disabled = false,
  renderFooter,
  onHaptic
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const current = options.find((opt) => opt.id === value) || options[0];
  const close = () => setOpen(false);

  const handleSelect = (nextId) => {
    onHaptic?.(8);
    if (nextId !== value) onChange?.(nextId);
    close();
  };

  const handleListKey = (event) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const choices = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
    if (!choices.length) return;
    event.preventDefault();
    const index = choices.indexOf(event.target);
    const next = {
      ArrowUp: (index - 1 + choices.length) % choices.length,
      ArrowDown: (index + 1) % choices.length,
      Home: 0,
      End: choices.length - 1
    }[event.key];
    choices[next].focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel || title}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          onHaptic?.(6);
          setOpen(true);
        }}
        className={`app-input inline-flex items-center justify-between gap-2 font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer ${className}`}
      >
        <span className="truncate">{current?.label ?? ''}</span>
        <CaretDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" weight="bold" />
      </button>

      <BottomSheet
        open={open}
        title={title}
        align="bottom"
        className={panelClassName}
        returnFocusRef={triggerRef}
        onClose={close}
        onDragClose={() => {
          onHaptic?.(6);
          close();
        }}
      >
        <div role="listbox" aria-label={title} className="app-select-options" onKeyDown={handleListKey}>
          {options.map((opt) => {
            const selected = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-tray-autofocus={opt.id === current?.id ? '' : undefined}
                disabled={disabled}
                onClick={() => handleSelect(opt.id)}
                className="tray-choice"
              >
                <span className="tray-choice-label">{opt.label}</span>
                <span className="tray-choice-mark" aria-hidden="true">
                  {selected && <Check size={14} weight="bold" />}
                </span>
              </button>
            );
          })}
        </div>
        {open && renderFooter?.(close)}
      </BottomSheet>
    </>
  );
}

export default InAppSelect;
