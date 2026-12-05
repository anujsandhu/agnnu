import { useAppStore } from '../store/useAppStore.js';

let sentryModule = null;
let sentryPromise = null;
let initialized = false;
let monitoringEnabled = true;
let longTaskObserver = null;
const bootStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

let imageHits = 0;
let imageMisses = 0;
let imageLoadSamples = 0;
let imageLoadTotalMs = 0;
let syncSamples = 0;
let syncTotalMs = 0;
let syncFailures = 0;

function getConfiguredDsn() {
  return (import.meta.env?.VITE_SENTRY_DSN || '').trim();
}

export function setMonitoringEnabled(next) {
  monitoringEnabled = Boolean(next);
  if (!monitoringEnabled && longTaskObserver) {
    try {
      longTaskObserver.disconnect();
    } catch {
      // Ignore
    }
    longTaskObserver = null;
  } else if (monitoringEnabled && initialized) {
    startLongTaskObserver();
  }
}

export function isMonitoringEnabled() {
  return monitoringEnabled;
}

function scrubSensitiveEvent(event) {
  if (!event || typeof event !== 'object') return event;

  // Strip user identity, IP, geo, captions, messages, or query strings before external telemetry
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    if (typeof event.request.url === 'string') {
      event.request.url = event.request.url.split('?')[0];
    }
  }
  if (event.extra) {
    delete event.extra.body;
    delete event.extra.message;
    delete event.extra.caption;
    delete event.extra.pinHash;
    delete event.extra.lat;
    delete event.extra.lng;
    delete event.extra.email;
    delete event.extra.phone;
    delete event.extra.token;
    delete event.extra.idToken;
    delete event.extra.pairingCode;
  }
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      data: b?.category === 'console' ? undefined : b?.data
    }));
  }
  return event;
}

async function loadSentryIfConfigured() {
  const dsn = getConfiguredDsn();
  if (!dsn || !monitoringEnabled) return null;
  if (sentryModule) return sentryModule;
  if (!sentryPromise) {
    sentryPromise = import('@sentry/react')
      .then((mod) => {
        sentryModule = mod;
        mod.init({
          dsn,
          sendDefaultPii: false,
          tracesSampleRate: 0.15,
          beforeSend: scrubSensitiveEvent
        });
        return mod;
      })
      .catch(() => null);
  }
  return sentryPromise;
}

function startLongTaskObserver() {
  if (!monitoringEnabled || longTaskObserver) return;
  if (typeof PerformanceObserver === 'undefined') return;
  try {
    const supported = PerformanceObserver.supportedEntryTypes || [];
    if (!supported.includes('longtask')) return;
    longTaskObserver = new PerformanceObserver((list) => {
      if (!monitoringEnabled) return;
      let countDelta = 0;
      let maxSeen = 0;
      for (const entry of list.getEntries()) {
        if (entry.duration >= 50) {
          countDelta += 1;
          if (entry.duration > maxSeen) maxSeen = entry.duration;
        }
      }
      if (countDelta > 0) {
        const prev = useAppStore.getState().perfTelemetry || {};
        useAppStore.getState().recordPerfTelemetry({
          longTaskCount: (prev.longTaskCount || 0) + countDelta,
          maxLongTaskMs: Math.round(Math.max(prev.maxLongTaskMs || 0, maxSeen))
        });
      }
    });
    longTaskObserver.observe({ type: 'longtask', buffered: false });
  } catch {
    // Ignore unsupported browsers
  }
}

/**
 * Initializes privacy-scrubbed runtime monitoring & lightweight performance instrumentation.
 * Sentry SDK is dynamically deferred so unused DSN setups incur zero startup bundle cost.
 */
export function initMonitoring() {
  if (initialized) return;
  initialized = true;
  startLongTaskObserver();

  if (getConfiguredDsn() && monitoringEnabled) {
    const schedule = typeof requestIdleCallback === 'function'
      ? (fn) => requestIdleCallback(fn, { timeout: 2500 })
      : (fn) => setTimeout(fn, 1500);
    schedule(() => {
      loadSentryIfConfigured().catch(() => {});
    });
  }
}

export function recordStartupReady() {
  if (!monitoringEnabled || typeof performance === 'undefined') return;
  const bootMs = Math.round(performance.now() - bootStartedAt);
  const mem = performance.memory;
  const memoryWarning = Boolean(
    mem?.jsHeapSizeLimit && mem?.usedJSHeapSize && (mem.usedJSHeapSize / mem.jsHeapSizeLimit) > 0.8
  );
  useAppStore.getState().recordPerfTelemetry({ bootMs, memoryWarning });
}

export function recordScreenTransition(tabName, durationMs) {
  if (!monitoringEnabled) return;
  const cleanMs = Math.max(0, Math.round(Number(durationMs) || 0));
  useAppStore.getState().recordPerfTelemetry({
    lastTransitionTab: String(tabName || '').slice(0, 24),
    lastTransitionMs: cleanMs
  });
}

export function recordImageCacheEvent({ hit = false, durationMs = null } = {}) {
  if (!monitoringEnabled) return;
  if (hit) imageHits += 1;
  else imageMisses += 1;
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0) {
    imageLoadSamples += 1;
    imageLoadTotalMs += durationMs;
  }
  const avgMs = imageLoadSamples > 0 ? Math.round(imageLoadTotalMs / imageLoadSamples) : null;
  useAppStore.getState().recordPerfTelemetry({
    imageCacheHits: imageHits,
    imageCacheMisses: imageMisses,
    imageLoadAvgMs: avgMs
  });
}

export function recordSyncTelemetry({ durationMs = 0, success = true, feature, attempts = 0, queueMs = 0 } = {}) {
  if (!monitoringEnabled) return;
  if (success) {
    syncSamples += 1;
    syncTotalMs += Math.max(0, Number(durationMs) || 0);
  } else {
    syncFailures += 1;
  }
  const syncAvgMs = syncSamples > 0 ? Math.round(syncTotalMs / syncSamples) : null;
  useAppStore.getState().recordPerfTelemetry({
    lastSyncOperation: feature ? { feature, elapsedMs: Math.round(durationMs), queueMs, attempts, success } : null,
    syncAvgMs,
    syncFailureCount: syncFailures
  });
}

export function getPerfMetricsSnapshot() {
  return { ...useAppStore.getState().perfTelemetry };
}

export function captureSafeError(err, context = {}) {
  if (!getConfiguredDsn() || !monitoringEnabled) return;
  loadSentryIfConfigured()
    .then((Sentry) => {
      Sentry?.captureException(err, {
        extra: {
          area: context.area || 'app',
          code: context.code || 'unknown'
        }
      });
    })
    .catch(() => {});
}
