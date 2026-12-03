import { create } from 'zustand';
import { getHapticsEnabled, setHapticsEnabled } from '../utils/haptics.js';

/**
 * Lightweight Zustand store for transient UI, sync telemetry, and preferences.
 * Persistent offline records live in LocalDatabase (Dexie / SQLite) + Firestore sync.
 */
export const useAppStore = create((set) => ({
  syncStatus: 'cached', // 'synced' | 'syncing' | 'cached' | 'offline' | 'error'
  connectionState: 'ONLINE', // 'ONLINE' | 'OFFLINE' | 'RECONNECTING' | 'SYNCING' | 'SYNC_ERROR'
  lastSyncAt: 0,
  pendingActionsCount: 0,
  uploadingCount: 0,
  uploadProgress: 0,
  failedCount: 0,
  lastError: '',
  hapticsEnabled: getHapticsEnabled(),
  perfTelemetry: {
    bootMs: null,
    lastRenderMs: null,
    workerActive: false,
    lastTransitionTab: '',
    lastTransitionMs: null,
    longTaskCount: 0,
    maxLongTaskMs: 0,
    imageCacheHits: 0,
    imageCacheMisses: 0,
    imageLoadAvgMs: null,
    syncAvgMs: null,
    syncFailureCount: 0,
    memoryWarning: false
  },

  setSyncStatus: (syncStatus) =>
    set((state) => ({
      syncStatus,
      lastSyncAt: syncStatus === 'synced' ? Date.now() : state.lastSyncAt
    })),

  setPendingActionsCount: (count) => set({ pendingActionsCount: Math.max(0, Number(count) || 0) }),

  setSyncTelemetry: (patch = {}) =>
    set((state) => ({
      ...state,
      ...patch
    })),

  toggleHapticsEnabled: (next) => {
    const val = Boolean(next);
    setHapticsEnabled(val);
    set({ hapticsEnabled: val });
  },

  recordPerfTelemetry: (patch) =>
    set((state) => ({
      perfTelemetry: { ...state.perfTelemetry, ...patch }
    }))
}));
