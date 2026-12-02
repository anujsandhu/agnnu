export function getNavigatorOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Probes active internet connectivity via navigator.onLine and a lightweight
 * no-store request to Firestore's public endpoint (CSP-allowed & bypasses local Capacitor assets).
 */
export async function probeInternetConnection() {
  if (!getNavigatorOnline()) return false;
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return true;
  }
  const proto = window.location?.protocol || '';
  if (proto !== 'http:' && proto !== 'https:') {
    return getNavigatorOnline();
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 3500) : null;
  try {
    // mode: 'no-cors' resolves (type === 'opaque') only when real DNS + TLS internet succeeds
    await fetch(`https://firestore.googleapis.com/?_p=${Date.now()}`, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller?.signal
    });
    return true;
  } catch {
    return false;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
