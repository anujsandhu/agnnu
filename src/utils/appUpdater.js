const AUTO_UPDATE_PREF_KEY = 'anvesha_auto_update_v1';
const DISMISSED_UPDATE_KEY = 'anvesha_dismissed_update_v1';

export const CURRENT_APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.0';
export const CURRENT_APP_BUILD =
  typeof __APP_BUILD__ !== 'undefined' ? Number(__APP_BUILD__) || 2 : 2;

export function compareVersions(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isUpdateNewer(remoteInfo) {
  if (!remoteInfo) return false;
  if (remoteInfo.swWaiting) return true;
  if (remoteInfo.build && Number(remoteInfo.build) > CURRENT_APP_BUILD) return true;
  if (remoteInfo.version && compareVersions(remoteInfo.version, CURRENT_APP_VERSION) > 0) {
    return true;
  }
  return false;
}

export function isNativeAppPlatform() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export function getAutoUpdatePref() {
  try {
    const raw = localStorage.getItem(AUTO_UPDATE_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setAutoUpdatePref(enabled) {
  try {
    localStorage.setItem(AUTO_UPDATE_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function getDismissedUpdateKey() {
  try {
    return sessionStorage.getItem(DISMISSED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function setDismissedUpdateKey(key) {
  try {
    sessionStorage.setItem(DISMISSED_UPDATE_KEY, key || '');
  } catch {
    // Ignore
  }
}

export function getVersionCheckUrl() {
  const envUrl = (import.meta.env.VITE_VERSION_CHECK_URL || '').trim();
  if (envUrl) return envUrl;
  const webUrl = (import.meta.env.VITE_WEB_APP_URL || '').trim().replace(/\/+$/, '');
  if (webUrl) return `${webUrl}/version.json`;
  if (typeof window !== 'undefined' && window.location?.protocol?.startsWith('http')) {
    return '/version.json';
  }
  return '';
}

export async function fetchRemoteVersionManifest() {
  const baseUrl = getVersionCheckUrl();
  if (!baseUrl) return null;
  const sep = baseUrl.includes('?') ? '&' : '?';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
  try {
    const res = await fetch(`${baseUrl}${sep}t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller?.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function applyWebUpdateNow(registration) {
  if (typeof window === 'undefined') return;
  try {
    if (registration?.waiting) {
      let reloaded = false;
      const onController = () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      };
      navigator.serviceWorker?.addEventListener?.('controllerchange', onController, { once: true });
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => {
        if (!reloaded) window.location.reload();
      }, 1500);
      return;
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if (registration) {
      await registration.update().catch(() => {});
    }
  } catch {
    // Ignore and fallback to clean reload
  }
  window.location.reload();
}

export function subscribeWebServiceWorkerUpdates(onSwUpdateReady) {
  if (
    typeof window === 'undefined' ||
    isNativeAppPlatform() ||
    !('serviceWorker' in navigator)
  ) {
    return () => {};
  }

  let activeReg = null;

  const inspectRegistration = (reg) => {
    if (!reg) return;
    activeReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) {
      onSwUpdateReady?.(reg);
      return;
    }
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          onSwUpdateReady?.(reg);
        }
      });
    });
  };

  navigator.serviceWorker.getRegistration('/sw.js').then((reg) => {
    if (reg) inspectRegistration(reg);
    else {
      navigator.serviceWorker.ready.then(inspectRegistration).catch(() => {});
    }
  });

  const triggerCheck = () => {
    if (document.visibilityState === 'visible') {
      activeReg?.update?.().catch(() => {});
    }
  };

  const intervalId = setInterval(triggerCheck, 5 * 60_000);
  document.addEventListener('visibilitychange', triggerCheck);

  return () => {
    clearInterval(intervalId);
    document.removeEventListener('visibilitychange', triggerCheck);
  };
}
