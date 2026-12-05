export function getNavigatorOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Probes active internet connectivity via navigator.onLine and a lightweight
 * no-store request to a dedicated connectivity endpoint outside the app cache.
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
    const response = await fetch('https://www.gstatic.com/generate_204', {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller?.signal
    });
    return response.type === 'opaque' || response.status === 204;
  } catch {
    return false;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
