import { CapacitorHttp } from '@capacitor/core';

const AGNNU_PUBLIC_ORIGIN = 'https://agunnu.vercel.app';

export function resolveAppApiUrl(override, path, runtime = globalThis.window) {
  const explicit = String(override || '').trim();
  if (explicit) return explicit;
  if (runtime?.Capacitor?.isNativePlatform?.()) return AGNNU_PUBLIC_ORIGIN + path;
  return /^https?:$/.test(runtime?.location?.protocol || '') ? path : '';
}

export function buildProfileInviteUrl(username) {
  const url = new URL('/', AGNNU_PUBLIC_ORIGIN);
  url.searchParams.set('u', username);
  return url.href;
}

export async function fetchAppApi(url, options, timeoutMs = 8000) {
  if (!globalThis.window?.Capacitor?.isNativePlatform?.()) return fetch(url, options);

  const { method, headers, body } = options;
  const result = await CapacitorHttp.request({
    url,
    method,
    headers,
    data: body ? JSON.parse(body) : undefined,
    responseType: 'json',
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
    disableRedirects: true
  });
  const data = result.status === 204 || result.status === 304 ? null : JSON.stringify(result.data ?? null);
  return new Response(data, { status: result.status, headers: result.headers });
}
