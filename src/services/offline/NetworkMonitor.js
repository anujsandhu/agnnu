import { getNavigatorOnline, probeInternetConnection } from '../../utils/network.js';

export const CONNECTION_STATE = Object.freeze({
  ONLINE: 'ONLINE',
  OFFLINE: 'OFFLINE',
  RECONNECTING: 'RECONNECTING'
});

/**
 * Reliable connectivity monitor that avoids blindly trusting navigator.onLine
 * and emits debounced connectivity transitions for SyncEngine and UI indicators.
 */
class NetworkMonitorService {
  constructor() {
    this.state = getNavigatorOnline() ? CONNECTION_STATE.ONLINE : CONNECTION_STATE.OFFLINE;
    this.lastVerifiedAt = 0;
    this.listeners = new Set();
    this.started = false;
    this.probeFn = probeInternetConnection;
    this.probeInFlight = null;
    this.probeRevision = 0;
  }

  setProbeFn(fn) {
    this.probeFn = fn || probeInternetConnection;
  }

  setState(nextState, meta = {}) {
    const changed = this.state !== nextState;
    this.state = nextState;
    if (nextState === CONNECTION_STATE.ONLINE) {
      this.lastVerifiedAt = Date.now();
    }
    if (changed || meta.forceEmit) {
      this.listeners.forEach((fn) => {
        try {
          fn(this.getSnapshot());
        } catch {
          // Ignore subscriber errors
        }
      });
    }
  }

  getSnapshot() {
    return {
      state: this.state,
      online: this.state === CONNECTION_STATE.ONLINE,
      lastVerifiedAt: this.lastVerifiedAt
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  async verifyConnectivity() {
    if (!getNavigatorOnline()) {
      this.setState(CONNECTION_STATE.OFFLINE);
      return false;
    }
    if (this.probeInFlight) return this.probeInFlight;

    const revision = this.probeRevision;
    const probe = (async () => {
      if (this.state === CONNECTION_STATE.OFFLINE) {
        this.setState(CONNECTION_STATE.RECONNECTING);
      }
      const reachable = await this.probeFn().catch(() => false) && getNavigatorOnline();
      if (revision !== this.probeRevision) return false;
      this.setState(reachable ? CONNECTION_STATE.ONLINE : CONNECTION_STATE.OFFLINE);
      return reachable;
    })();
    this.probeInFlight = probe;

    try {
      return await probe;
    } finally {
      if (this.probeInFlight === probe) this.probeInFlight = null;
    }
  }

  start() {
    if (this.started || typeof window === 'undefined') return () => {};
    this.started = true;

    const onOnline = () => {
      this.setState(CONNECTION_STATE.RECONNECTING);
      this.verifyConnectivity();
    };
    const onOffline = () => {
      this.probeRevision += 1;
      this.probeInFlight = null;
      this.setState(CONNECTION_STATE.OFFLINE);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        this.verifyConnectivity();
      }
    };
    const onFocus = () => {
      this.verifyConnectivity();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);

    // Periodic recovery probe when OS reports connected but state is still OFFLINE/RECONNECTING
    const recoveryTimer = setInterval(() => {
      if (this.state !== CONNECTION_STATE.ONLINE && getNavigatorOnline() && document.visibilityState === 'visible') {
        this.verifyConnectivity();
      }
    }, 8000);
    recoveryTimer?.unref?.();

    // Initial async probe without blocking startup
    this.verifyConnectivity();

    return () => {
      this.started = false;
      this.probeRevision += 1;
      this.probeInFlight = null;
      clearInterval(recoveryTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }
}

export const NetworkMonitor = new NetworkMonitorService();
