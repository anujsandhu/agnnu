import { BottomSheet } from './BottomSheet';
import { Warning } from '@phosphor-icons/react';
import { Button } from './Button';

/**
 * Confirmation tray with dismissal blocked while the action is running.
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
  return (
    <BottomSheet
      open={open}
      label={title}
      layer={120}
      className="tray-compact"
      onClose={busy ? undefined : onCancel}
      footer={(
          <div className="grid grid-cols-2 gap-2.5">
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
      )}
    >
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
          <Warning className="w-4 h-4" weight="bold" />
        </div>
        <div>
          <h3 className="tray-title">
            {title}
          </h3>
          {description && (
            <p className="type-body text-[var(--text-muted)] mt-1">
              {description}
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

export default ConfirmDialog;
