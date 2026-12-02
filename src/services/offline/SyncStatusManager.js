import { useAppStore } from '../../store/useAppStore.js';
import { LocalDatabase } from './LocalDatabase.js';
import { CONNECTION_STATE, NetworkMonitor } from './NetworkMonitor.js';
import { SyncQueue } from './SyncQueue.js';

export const SYNC_UI_STATE = Object.freeze({
  ONLINE: 'ONLINE',
  OFFLINE: 'OFFLINE',
  RECONNECTING: 'RECONNECTING',
  SYNCING: 'SYNCING',
  SYNC_ERROR: 'SYNC_ERROR'
});

/**
 * Computes unified UI connection & sync state across NetworkMonitor, SyncQueue, and AttachmentQueue.
 */
class SyncStatusService {
  constructor() {
    this.snapshot = {
      state: NetworkMonitor.getSnapshot().online ? SYNC_UI_STATE.ONLINE : SYNC_UI_STATE.OFFLINE,
      pendingCount: 0,
      uploadingCount: 0,
      uploadProgress: 0,
      failedCount: 0,
      lastSyncAt: 0,
      lastError: ''
    };
    this.listeners = new Set();
    this.isDraining = false;
  }

  getSnapshot() {
    return this.snapshot;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  setDraining(active) {
    this.isDraining = Boolean(active);
    this.refresh();
  }

  async refresh({ lastSyncAt = null, lastError = null } = {}) {
    const net = NetworkMonitor.getSnapshot();
    const summary = await SyncQueue.getPendingSummary().catch(() => ({
      activeCount: 0,
      failed: 0
    }));
    const attachments = await LocalDatabase.getAll('attachments').catch(() => []);
    const uploadingAttachments = attachments.filter((a) => a.uploadStatus === 'UPLOADING');
    const uploadingCount = uploadingAttachments.length;
    const avgProgress =
      uploadingCount > 0
        ? Math.round(
            (uploadingAttachments.reduce((acc, item) => acc + (item.progress || 0), 0) /
              uploadingCount) *
              100
          )
        : 0;

    let state = SYNC_UI_STATE.ONLINE;
    if (net.state === CONNECTION_STATE.OFFLINE) {
      state = SYNC_UI_STATE.OFFLINE;
    } else if (net.state === CONNECTION_STATE.RECONNECTING) {
      state = SYNC_UI_STATE.RECONNECTING;
    } else if (this.isDraining || uploadingCount > 0 || summary.activeCount > 0) {
      state = SYNC_UI_STATE.SYNCING;
    } else if (summary.failed > 0) {
      state = SYNC_UI_STATE.SYNC_ERROR;
    }

    this.snapshot = {
      state,
      pendingCount: summary.activeCount,
      uploadingCount,
      uploadProgress: avgProgress,
      failedCount: summary.failed,
      lastSyncAt: lastSyncAt || this.snapshot.lastSyncAt,
      lastError: lastError !== null ? lastError : summary.failed > 0 ? this.snapshot.lastError : ''
    };

    const store = useAppStore.getState();
    store.setPendingActionsCount(summary.activeCount);
    store.setSyncTelemetry?.({
      connectionState: state,
      uploadingCount,
      uploadProgress: avgProgress,
      failedCount: summary.failed,
      lastError: this.snapshot.lastError,
      lastSyncAt: this.snapshot.lastSyncAt
    });
    if (state === SYNC_UI_STATE.OFFLINE) store.setSyncStatus('offline');
    else if (state === SYNC_UI_STATE.SYNCING || state === SYNC_UI_STATE.RECONNECTING) store.setSyncStatus('syncing');
    else if (state === SYNC_UI_STATE.SYNC_ERROR) store.setSyncStatus('error');
    else store.setSyncStatus('synced');

    this.listeners.forEach((fn) => {
      try {
        fn(this.snapshot);
      } catch {
        // Ignore listener error
      }
    });
    return this.snapshot;
  }
}

export const SyncStatusManager = new SyncStatusService();
