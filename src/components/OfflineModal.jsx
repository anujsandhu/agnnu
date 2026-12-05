import { useState } from 'react';
import { BottomSheet } from './ui/BottomSheet';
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

  const close = () => {
    haptic?.(6);
    onDismiss?.();
  };

  return (
    <BottomSheet
      open={open}
      role="alertdialog"
      labelledBy="offline-modal-title"
      layer={140}
      className="tray-compact text-center"
      onClose={onDismiss && close}
    >
      <div
        className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl text-[var(--accent)]"
        style={{ background: 'var(--accent-tint)' }}
      >
        <WifiSlash className="h-7 w-7" weight="duotone" />
      </div>

      <h2
        id="offline-modal-title"
        className="tray-title"
      >
        Turn on your internet
      </h2>
      <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-[var(--text-muted)]">
        {featureMessage ||
          'Connect Wi-Fi or mobile data to sync partner updates and cloud albums.'}
      </p>

      {statusMsg && (
        <div
          role="status"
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
    </BottomSheet>
  );
}
