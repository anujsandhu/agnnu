import { useAppStore } from '../../store/useAppStore.js';
import { LocalDatabase } from './LocalDatabase.js';
import { CONNECTION_STATE, NetworkMonitor } from './NetworkMonitor.js';
import { SyncQueue } from './SyncQueue.js';
import { getCoupleAccess } from '../firestore.js';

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
    this.refreshRevision = 0;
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
    const revision = ++this.refreshRevision;
    if (lastSyncAt) this.snapshot.lastSyncAt = lastSyncAt;
    const summary = await SyncQueue.getPendingSummary().catch(() => ({
      activeCount: 0,
      failed: 0
    }));
    const uploadingAttachments = await LocalDatabase.query('attachments', { where: { uploadStatus: 'UPLOADING' } }).catch(() => []);
    if (revision !== this.refreshRevision) return this.snapshot;
    const net = NetworkMonitor.getSnapshot();
    const access = getCoupleAccess();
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
    } else if (access.status === 'blocked' || summary.failed > 0) {
      state = SYNC_UI_STATE.SYNC_ERROR;
    } else if (access.status === 'connecting') {
      state = SYNC_UI_STATE.RECONNECTING;
    } else if (access.status === 'ready' && (this.isDraining || uploadingCount > 0 || summary.activeCount > 0)) {
      state = SYNC_UI_STATE.SYNCING;
    }

    this.snapshot = {
      state,
      pendingCount: summary.activeCount,
      uploadingCount,
      uploadProgress: avgProgress,
      failedCount: summary.failed,
      lastSyncAt: lastSyncAt || this.snapshot.lastSyncAt,
      lastError: access.status === 'blocked' ? access.error : lastError ?? (summary.failed ? this.snapshot.lastError : '')
    };

    const store = useAppStore.getState();
    store.setPendingActionsCount(summary.activeCount);
    store.setSyncTelemetry?.({
      connectionState: state,
      failedType: summary.failedTypes?.length === 1 ? summary.failedTypes[0] : null,
      uploadingCount,
      uploadProgress: avgProgress,
      failedCount: summary.failed,
      lastError: this.snapshot.lastError,
      lastSyncAt: this.snapshot.lastSyncAt
    });
    if (state === SYNC_UI_STATE.OFFLINE) store.setSyncStatus('offline');
    else if (state === SYNC_UI_STATE.SYNCING || state === SYNC_UI_STATE.RECONNECTING) store.setSyncStatus('syncing');
    else if (state === SYNC_UI_STATE.SYNC_ERROR) store.setSyncStatus('error');
    else store.setSyncStatus(access.status === 'local' ? 'cached' : 'synced');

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
