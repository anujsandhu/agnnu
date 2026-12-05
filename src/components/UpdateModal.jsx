import { useState } from 'react';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import { BottomSheet } from './ui/BottomSheet';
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
  notificationFocus,
  updateInfo,
  onUpdateNow,
  onLater,
  haptic
}) {
  const [openingStore, setOpeningStore] = useState(false);
  useNotificationHighlight(open && notificationFocus?.target === 'update' ? notificationFocus : null, 'update-dialog');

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

  const close = () => {
    haptic?.(5);
    onLater?.();
  };

  return (
    <BottomSheet open={open} portal={false} labelledBy="update-modal-title" layer={50} onClose={onLater && close}>
      <div className="mb-3.5 flex items-center gap-3" data-notification-anchor="update-dialog">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)]/16 text-[var(--accent)]">
          <Sparkle className="h-5.5 w-5.5" weight="fill" />
        </span>
        <div className="min-w-0">
          <h2
            id="update-modal-title"
            className="tray-title"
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
          onClick={close}
          className="app-well flex h-10 w-full items-center justify-center text-[12.5px] font-medium text-[var(--text-muted)] active:scale-[0.985]"
        >
          Update later
        </button>
      </div>
    </BottomSheet>
  );
}
