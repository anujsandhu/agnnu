import { AppPermissions } from './appPermissionsPlugin.js';

const AUTO_UPDATE_PREF_KEY = 'anvesha_auto_update_v1';
const DISMISSED_UPDATE_KEY = 'anvesha_dismissed_update_v1';
const ATTEMPTED_UPDATE_KEY = 'anvesha_attempted_update_v1';
const NOTIFIED_UPDATE_KEY = 'anvesha_notified_update_v1';

export const GITHUB_REPO = (
  import.meta.env?.VITE_GITHUB_REPO || 'anujsandhu/anvesha'
).trim();
export const PLAY_STORE_PACKAGE_ID = 'agunnu.vercel.app';
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PLAY_STORE_PACKAGE_ID}`;
export const GITHUB_RELEASES_LATEST_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_LATEST_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RAW_VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/public/version.json`;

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
    if (va > (pb[i] || 0)) return 1;
    if (va < (pb[i] || 0)) return -1;
  }
  return 0;
}

export function parseGitHubRelease(release) {
  if (!release || typeof release !== 'object' || release.draft) return null;
  const rawTag = String(release.tag_name || release.name || '').trim();
  const cleanVer = rawTag.replace(/^v/i, '').split(/[-+]/)[0];
  if (!/^\d+\.\d+/.test(cleanVer)) return null;

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const releaseApkAsset =
    assets.find((a) => /\.apk$/i.test(a?.name || '') && /release/i.test(a?.name || '')) ||
    assets.find((a) => /\.apk$/i.test(a?.name || ''));

  return {
    version: cleanVer,
    build: null,
    notes: String(release.body || '').trim() || `New release ${rawTag} on GitHub.`,
    apkUrl: releaseApkAsset?.browser_download_url || release.html_url || GITHUB_RELEASES_LATEST_PAGE,
    webUrl: release.html_url || GITHUB_RELEASES_LATEST_PAGE,
    releasedAt: release.published_at || release.created_at || null,
    source: 'github-release'
  };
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

export function pickNewestCandidate(candidates) {
  let best = null;
  for (const cand of candidates) {
    if (!cand) continue;
    if (!best) {
      best = cand;
      continue;
    }
    const verCmp = compareVersions(cand.version || '0.0.0', best.version || '0.0.0');
    if (verCmp > 0) {
      best = { ...best, ...cand };
    } else if (verCmp === 0) {
      const candBuild = Number(cand.build) || 0;
      const bestBuild = Number(best.build) || 0;
      if (candBuild > bestBuild || (cand.apkUrl && !best.apkUrl)) {
        best = { ...best, ...cand };
      }
    }
  }
  return best;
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
    return localStorage.getItem(DISMISSED_UPDATE_KEY) || sessionStorage.getItem(DISMISSED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function setDismissedUpdateKey(key) {
  try {
    if (key) {
      localStorage.setItem(DISMISSED_UPDATE_KEY, key);
      sessionStorage.setItem(DISMISSED_UPDATE_KEY, key);
    } else {
      localStorage.removeItem(DISMISSED_UPDATE_KEY);
      sessionStorage.removeItem(DISMISSED_UPDATE_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getAttemptedUpdateKey() {
  try {
    return sessionStorage.getItem(ATTEMPTED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAttemptedUpdateKey(key) {
  try {
    if (key) sessionStorage.setItem(ATTEMPTED_UPDATE_KEY, key);
    else sessionStorage.removeItem(ATTEMPTED_UPDATE_KEY);
  } catch {
    // Ignore
  }
}

async function fetchJsonNoStore(url, headers = {}) {
  if (!url) return null;
  const sep = url.includes('?') ? '&' : '?';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const res = await fetch(`${url}${sep}t=${Date.now()}`, {
      cache: 'no-store',
      headers,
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

export function getNotifiedUpdateKey() {
  try {
    return localStorage.getItem(NOTIFIED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function setNotifiedUpdateKey(key) {
  try {
    if (key) localStorage.setItem(NOTIFIED_UPDATE_KEY, key);
    else localStorage.removeItem(NOTIFIED_UPDATE_KEY);
  } catch {
    // Ignore
  }
}

export async function checkNativePlayStoreUpdate() {
  if (!isNativeAppPlatform()) return { available: false };
  try {
    return await AppPermissions.checkPlayStoreUpdate();
  } catch {
    return { available: false };
  }
}

export async function startNativePlayStoreUpdate() {
  if (!isNativeAppPlatform()) return { started: false };
  try {
    return await AppPermissions.startPlayStoreUpdate();
  } catch {
    return { started: false };
  }
}

export async function openNativePlayStore() {
  if (!isNativeAppPlatform()) return false;
  try {
    const res = await AppPermissions.openPlayStore();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function fetchRemoteVersionManifest() {
  if (!isNativeAppPlatform()) {
    return null;
  }

  const customUrl = (import.meta.env?.VITE_VERSION_CHECK_URL || '').trim();
  const candidates = [];
  if (customUrl) {
    const customManifest = await fetchJsonNoStore(customUrl);
    if (customManifest) {
      candidates.push({
        ...customManifest,
        source: 'custom',
        playUrl: customManifest.playUrl || PLAY_STORE_URL
      });
    }
  }
  const rawManifest = await fetchJsonNoStore(GITHUB_RAW_VERSION_URL);
  if (rawManifest) {
    candidates.push({
      ...rawManifest,
      source: 'github-raw',
      playUrl: rawManifest.playUrl || PLAY_STORE_URL
    });
  }

  return pickNewestCandidate(candidates);
}

export async function applyWebUpdateNow(registration, updateKey = '') {
  if (typeof window === 'undefined') return;
  if (updateKey) setAttemptedUpdateKey(updateKey);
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
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    } else if (registration) {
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
