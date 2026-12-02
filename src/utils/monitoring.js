import * as Sentry from '@sentry/react';
import { useAppStore } from '../store/useAppStore.js';

let initialized = false;
const bootStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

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
  }
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      data: b?.category === 'console' ? undefined : b?.data
    }));
  }
  return event;
}

/**
 * Initializes privacy-scrubbed runtime monitoring & local performance telemetry.
 * Remote reporting activates only when VITE_SENTRY_DSN is explicitly configured.
 */
export function initMonitoring() {
  if (initialized) return;
  initialized = true;

  const dsn = (import.meta.env?.VITE_SENTRY_DSN || '').trim();
  if (dsn) {
    Sentry.init({
      dsn,
      sendDefaultPii: false,
      tracesSampleRate: 0.15,
      beforeSend: scrubSensitiveEvent
    });
  }
}

export function recordStartupReady() {
  if (typeof performance === 'undefined') return;
  const bootMs = Math.round(performance.now() - bootStartedAt);
  useAppStore.getState().recordPerfTelemetry({ bootMs });
}

export function captureSafeError(err, context = {}) {
  const dsn = (import.meta.env?.VITE_SENTRY_DSN || '').trim();
  if (!dsn) return;
  Sentry.captureException(err, {
    extra: {
      area: context.area || 'app',
      code: context.code || 'unknown'
    }
  });
}
