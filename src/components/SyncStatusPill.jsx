import { AnimatePresence, motion } from 'framer-motion';
import { ArrowsClockwise, CheckCircle, CloudArrowUp, WarningCircle, WifiSlash, X } from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore.js';
import { SYNC_UI_STATE, SyncEngine } from '../services/offline/index.js';

function formatSyncTime(ts) {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

/**
 * Centralized Phase 10 Network & Synchronization Status Pill.
 * Displays ONLINE / OFFLINE / RECONNECTING / SYNCING / SYNC_ERROR with pending & progress telemetry.
 */
export default function SyncStatusPill({ haptic, compact = false }) {
  const connectionState = useAppStore((s) => s.connectionState);
  const pendingCount = useAppStore((s) => s.pendingActionsCount);
  const uploadingCount = useAppStore((s) => s.uploadingCount);
  const uploadProgress = useAppStore((s) => s.uploadProgress);
  const failedCount = useAppStore((s) => s.failedCount);
  const lastSyncAt = useAppStore((s) => s.lastSyncAt);

  const isError = connectionState === SYNC_UI_STATE.SYNC_ERROR || failedCount > 0;
  const visible = compact ? isError : connectionState !== SYNC_UI_STATE.ONLINE || pendingCount > 0 || uploadingCount > 0 || failedCount > 0;

  if (!visible && compact) return null;

  if (!visible) return null;

  let toneClass = 'border-[var(--border-subtle)] bg-[var(--surface-card-strong)] text-[var(--text-muted)]';
  let label = lastSyncAt ? `Synced ${formatSyncTime(lastSyncAt)}` : 'Online';
  let Icon = CheckCircle;
  let spin = false;

  if (connectionState === SYNC_UI_STATE.OFFLINE) {
    toneClass = 'border-amber-400/35 bg-[var(--surface-card-strong)] text-amber-400';
    label = pendingCount > 0 ? `Offline · ${pendingCount} queued` : 'Offline · Saved locally';
    Icon = WifiSlash;
  } else if (connectionState === SYNC_UI_STATE.RECONNECTING) {
    toneClass = 'border-[var(--accent)]/40 bg-[var(--surface-card-strong)] text-[var(--accent)]';
    label = 'Reconnecting…';
    Icon = ArrowsClockwise;
    spin = true;
  } else if (connectionState === SYNC_UI_STATE.SYNCING) {
    toneClass = 'border-[var(--accent)]/40 bg-[var(--surface-card-strong)] text-[var(--accent)]';
    if (uploadingCount > 0) {
      label = `Uploading ${uploadProgress > 0 ? `${uploadProgress}%` : `${uploadingCount}`}`;
      Icon = CloudArrowUp;
    } else {
      label = pendingCount > 0 ? `Syncing ${pendingCount}…` : 'Syncing…';
      Icon = ArrowsClockwise;
      spin = true;
    }
  } else if (isError) {
    toneClass = 'border-rose-400/40 bg-[var(--surface-card-strong)] text-rose-400';
    label = `${failedCount || 1} failed · Tap to retry`;
    Icon = WarningCircle;
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={connectionState}
          initial={{ opacity: 0, y: -6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.96 }}
          transition={{ duration: 0.16 }}
          className={`fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border pl-3.5 pr-2 py-1 text-[11px] font-semibold shadow-[var(--shadow-strong)] ${toneClass}`}
          style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
          aria-live="polite"
        >
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              SyncEngine.manualRetry();
            }}
            className="flex items-center gap-1.5 pr-1 active:scale-95 cursor-pointer"
          >
            <Icon className={`h-3.5 w-3.5 shrink-0 ${spin ? 'animate-spin' : ''}`} weight="bold" />
            <span>{label}</span>
          </button>
          {isError && (
            <button
              type="button"
              aria-label="Dismiss failed sync badge"
              onClick={(e) => {
                e.stopPropagation();
                haptic?.(4);
                SyncEngine.dismissFailed();
              }}
              className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-400/15 hover:bg-rose-400/25 cursor-pointer"
            >
              <X className="h-2.5 w-2.5" weight="bold" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
