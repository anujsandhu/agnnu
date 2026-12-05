import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion, useDragControls, useIsPresent, useReducedMotion } from 'framer-motion';
import { ArrowsInSimple, ArrowsOutSimple, X } from '@phosphor-icons/react';
import { M3_SHEET_SPRING } from '../../utils/androidMotion.js';
import './bottom-sheet.css';

const focusable = 'button:not(:disabled), input:not(:disabled):not([type="hidden"]), a[href], select:not(:disabled), textarea:not(:disabled), [tabindex]';

function topSheet() {
  const panels = [...document.querySelectorAll('[data-bottom-sheet]')];
  const portaled = panels.filter((panel) => panel.parentElement.parentElement === document.body);
  return (portaled.length ? portaled : panels).reduce((top, panel) => (
    !top || Number(panel.dataset.bottomSheet) >= Number(top.dataset.bottomSheet) ? panel : top
  ), null);
}

export function hasHigherTray(layer) {
  return Number(topSheet()?.dataset.bottomSheet) > layer;
}

function SheetPanel({ layer, ...props }) {
  const present = useIsPresent();

  return (
    <Motion.section
      {...props}
      data-bottom-sheet={present ? layer : undefined}
      inert={!present}
      aria-hidden={present ? undefined : true}
    />
  );
}

export function TrayExpandButton({ expanded, onChange, label }) {
  const Icon = expanded ? ArrowsInSimple : ArrowsOutSimple;
  return (
    <button type="button" className="tray-close" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
      aria-expanded={expanded} onClick={() => onChange(!expanded)}>
      <Icon size={18} weight="bold" aria-hidden="true" />
    </button>
  );
}

export function BottomSheet({
  open,
  title,
  label = title,
  labelledBy,
  description,
  role = 'dialog',
  layer = 130,
  onClose,
  onDragClose,
  onBack = true,
  portal = true,
  returnFocusRef,
  manageFocus = true,
  className = '',
  bodyClassName = '',
  bodyRef,
  bodyGestures,
  align = 'center',
  expanded,
  onExpandedChange,
  header,
  footer,
  children
}) {
  const panelRef = useRef(null);
  const pressedBackdrop = useRef(false);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();
  const travel = reduceMotion ? 0 : align === 'bottom' ? '100%' : 32;

  const startHeaderDrag = (event) => {
    if (!onClose || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (event.target.closest('button, a, input, textarea, select, summary, nav, [data-no-sheet-drag]')) return;
    dragControls.start(event);
  };

  useEffect(() => {
    if (!open || !manageFocus) return undefined;
    const previous = returnFocusRef?.current || document.activeElement;
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && panel === topSheet() && !panel.contains(document.activeElement)) {
        const target = panel.querySelector('[data-tray-autofocus]') || panel;
        target.focus({ preventScroll: true });
        if (target !== panel) target.scrollIntoView({ block: 'nearest' });
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      // A newly opened sheet may already have moved focus to itself.
      if (previous?.isConnected && (document.activeElement === document.body ||
        panelRef.current?.contains(document.activeElement))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, manageFocus, returnFocusRef]);

  useEffect(() => {
    if (!open || !onBack) return undefined;
    const dismiss = (event) => {
      if (event.defaultPrevented || panelRef.current !== topSheet()) return;
      event.preventDefault();
      onClose?.();
    };
    window.addEventListener('agnnu:back', dismiss, true);
    return () => window.removeEventListener('agnnu:back', dismiss, true);
  }, [open, onBack, onClose]);

  const handleKeyDown = (event) => {
    if (panelRef.current !== topSheet() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll(focusable)].filter((element) => (
      element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length
    ));
    const first = controls[0];
    const last = controls.at(-1);
    if (!controls.includes(event.target) || (event.shiftKey ? event.target === first : event.target === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };

  if (typeof document === 'undefined') return null;

  const sheet = (
    <AnimatePresence>
      {open && (
        <Motion.div
          className="tray-backdrop"
          data-align={align}
          data-expanded={onExpandedChange ? expanded : undefined}
          style={{ zIndex: layer }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.08 : 0.22 }}
          onPointerDown={(event) => {
            pressedBackdrop.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (pressedBackdrop.current && event.target === event.currentTarget) onClose?.();
            pressedBackdrop.current = false;
          }}
        >
          <SheetPanel
            layer={layer}
            ref={panelRef}
            role={role}
            aria-modal="true"
            aria-label={labelledBy ? undefined : label}
            aria-labelledby={labelledBy}
            tabIndex={-1}
            data-no-tab-swipe
            data-expanded={onExpandedChange ? expanded : undefined}
            className={`tray-panel ${className}`}
            initial={{ y: travel }}
            animate={{ y: 0 }}
            exit={{ y: travel }}
            transition={M3_SHEET_SPRING}
            drag={onClose ? 'y' : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: onExpandedChange && !expanded ? 0.22 : 0, bottom: 0.65 }}
            dragMomentum={false}
            onDragEnd={(_, info) => {
              if (onExpandedChange && !expanded && (info.offset.y < -65 || (info.offset.y < -20 && info.velocity.y < -400))) {
                onExpandedChange(true);
              } else if (info.offset.y > 75 || (info.offset.y > 20 && info.velocity.y > 400)) {
                if (expanded) onExpandedChange(false);
                else (onDragClose || onClose)?.();
              }
            }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            {onClose && (
              <div className="tray-grip" aria-hidden="true" onPointerDown={startHeaderDrag}>
                <span />
              </div>
            )}
            {(header || title) && (
              <div className="tray-heading-zone" onPointerDown={startHeaderDrag}>
                {header || (
                  <header className="tray-header">
                    <div>
                      <h2>{title}</h2>
                      {description && <p>{description}</p>}
                    </div>
                    {onClose && (
                      <button type="button" aria-label="Close" className="tray-close" onClick={onClose}>
                        <X size={18} weight="bold" aria-hidden="true" />
                      </button>
                    )}
                  </header>
                )}
              </div>
            )}
            <div ref={bodyRef} className={`tray-body ${bodyClassName}`} {...bodyGestures}>{children}</div>
            {footer && <footer className="tray-footer">{footer}</footer>}
          </SheetPanel>
        </Motion.div>
      )}
    </AnimatePresence>
  );

  return portal ? createPortal(sheet, document.body) : sheet;
}
