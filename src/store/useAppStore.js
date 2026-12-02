import { create } from 'zustand';
import { getHapticsEnabled, setHapticsEnabled } from '../utils/haptics.js';

/**
 * Lightweight Zustand store for transient UI, sync telemetry, and preferences.
 * Real-time couple data remains strictly owned by Firestore onSnapshot listeners.
 */
export const useAppStore = create((set) => ({
  syncStatus: 'cached', // 'synced' | 'syncing' | 'cached' | 'offline' | 'error'
  lastSyncAt: 0,
  pendingActionsCount: 0,
  hapticsEnabled: getHapticsEnabled(),
  perfTelemetry: {
    bootMs: null,
    lastRenderMs: null,
    workerActive: false
  },

  setSyncStatus: (syncStatus) =>
    set((state) => ({
      syncStatus,
      lastSyncAt: syncStatus === 'synced' ? Date.now() : state.lastSyncAt
    })),

  setPendingActionsCount: (count) => set({ pendingActionsCount: Math.max(0, Number(count) || 0) }),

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
