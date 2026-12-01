export function getNavigatorOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Probes active internet connectivity via navigator.onLine and a lightweight
 * no-store request on HTTP(S) origins (or falls back cleanly on file/capacitor schemes).
 */
export async function probeInternetConnection() {
  if (!getNavigatorOnline()) return false;
  if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) {
    return true;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 3500) : null;
  try {
    const res = await fetch(`/manifest.webmanifest?ping=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal
    });
    return Boolean(res && res.ok);
  } catch {
    return getNavigatorOnline() ? false : false;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
