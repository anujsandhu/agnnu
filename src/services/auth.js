import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  onIdTokenChanged,
  signInAnonymously
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: (import.meta.env?.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env?.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env?.VITE_FIREBASE_APP_ID || '').trim()
};

const AUTH_UID_CACHE_KEY = 'anvesha_firebase_uid_v1';
const COUPLE_ROLE_CACHE_KEY = 'anvesha_firebase_role_v1';
const AUTH_DISABLED_CACHE_KEY = 'agnnu_fb_auth_disabled_until_v1';
const AUTH_DISABLED_TTL_MS = 60 * 60_000;

function readAuthDisabledError() {
  try {
    const raw = localStorage.getItem(AUTH_DISABLED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.until > Date.now() && parsed?.code) return parsed.code;
    localStorage.removeItem(AUTH_DISABLED_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeAuthDisabledError(code) {
  try {
    if (!code) localStorage.removeItem(AUTH_DISABLED_CACHE_KEY);
    else localStorage.setItem(AUTH_DISABLED_CACHE_KEY, JSON.stringify({ code, until: Date.now() + AUTH_DISABLED_TTL_MS }));
  } catch {
    // Ignore storage errors
  }
}

let authInitPromise = null;
let authRetryAt = 0;
let lastAuthFailure = null;
let lastAuthState = {
  uid: readCachedAuthUid(),
  status: 'idle', // 'idle' | 'authenticating' | 'authenticated' | 'offline' | 'unconfigured' | 'error'
  error: ''
};
const authListeners = new Set();

function readCachedAuthUid() {
  try {
    return localStorage.getItem(AUTH_UID_CACHE_KEY) || null;
  } catch {
    return null;
  }
}

function writeCachedAuthUid(uid, role = null) {
  try {
    if (uid) localStorage.setItem(AUTH_UID_CACHE_KEY, uid);
    if (role) localStorage.setItem(COUPLE_ROLE_CACHE_KEY, role);
  } catch {
    // Ignore storage errors
  }
}

function clearCachedAuthIdentity() {
  try {
    localStorage.removeItem(AUTH_UID_CACHE_KEY);
    localStorage.removeItem(COUPLE_ROLE_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function emitAuthState(next) {
  const merged = { ...lastAuthState, ...next };
  if (merged.uid === lastAuthState.uid && merged.status === lastAuthState.status && merged.error === lastAuthState.error) return;
  lastAuthState = merged;
  authListeners.forEach((fn) => {
    try {
      fn(lastAuthState);
    } catch {
      // Ignore listener errors
    }
  });
}

export function isFirebaseAuthConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseAppInstance() {
  if (!isFirebaseAuthConfigured()) return null;
  return getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
}

let firebaseAuth;
function getSessionAuth(app) {
  if (firebaseAuth) return firebaseAuth;
  try {
    firebaseAuth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence]
    });
    const emulator = import.meta.env?.DEV && /^127\.0\.0\.1:(\d+)$/.exec(import.meta.env?.VITE_FIREBASE_AUTH_EMULATOR_HOST || '');
    if (emulator) connectAuthEmulator(firebaseAuth, `http://127.0.0.1:${emulator[1]}`, { disableWarnings: true });
  } catch (error) {
    if (error.code !== 'auth/already-initialized') throw error;
    firebaseAuth = getAuth(app);
  }
  return firebaseAuth;
}

export function getCachedAuthUid() {
  return lastAuthState.uid || readCachedAuthUid();
}

export function subscribeAuthState(cb) {
  authListeners.add(cb);
  cb(lastAuthState);
  return () => authListeners.delete(cb);
}

export function attachAuthObserver() {
  const app = getFirebaseAppInstance();
  if (!app) {
    emitAuthState({ status: 'unconfigured' });
    return () => {};
  }
  try {
    const auth = getSessionAuth(app);
    return onAuthStateChanged(auth, (user) => {
      if (user?.uid) {
        writeCachedAuthUid(user.uid);
        emitAuthState({ uid: user.uid, status: 'authenticated', error: '' });
        return;
      }

      // A signed-out Firebase session must not leave a stale UID or couple role
      // available to offline UI and background identity consumers.
      clearCachedAuthIdentity();
      lastAuthFailure = null;
      authRetryAt = 0;
      emitAuthState({ uid: null, status: 'idle', error: '' });
    });
  } catch (err) {
    emitAuthState({ status: 'error', error: err?.message || 'Auth observer failed' });
    return () => {};
  }
}

/**
 * Ensures an authenticated Firebase session exists for Firestore security rules
 * and authenticated serverless API requests without blocking offline startup.
 */
export function getAuthFailureMessage(code) {
  if (['auth/configuration-not-found', 'auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(code)) {
    return 'Firebase sign-in is unavailable for this project.';
  }
  if (['auth/invalid-api-key', 'auth/app-not-authorized', 'auth/unauthorized-domain'].includes(code)) {
    return 'Firebase is rejecting this app’s sign-in configuration.';
  }
  return 'Cloud sign-in is temporarily unavailable.';
}

export async function ensureFirebaseAuth({ force = false } = {}) {
  if (!isFirebaseAuthConfigured()) {
    emitAuthState({ status: 'unconfigured' });
    return { uid: null, authenticated: false, reason: 'unconfigured' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = getCachedAuthUid();
    emitAuthState({ uid: cached, status: 'offline' });
    return { uid: cached, authenticated: false, reason: 'offline' };
  }

  if (authInitPromise) return authInitPromise;

  authInitPromise = (async () => {
    try {
      const auth = getSessionAuth(getFirebaseAppInstance());
      await auth.authStateReady();
      let uid = auth.currentUser?.uid;
      if (!uid) {
        const cachedDisabledCode = !force ? readAuthDisabledError() : null;
        if (cachedDisabledCode) {
          lastAuthFailure = { uid: getCachedAuthUid(), authenticated: false, error: cachedDisabledCode };
          return lastAuthFailure;
        }
        if (!force && Date.now() < authRetryAt && lastAuthFailure) return lastAuthFailure;
        emitAuthState({ status: 'authenticating', error: '' });
        const credential = await signInAnonymously(auth);
        uid = credential.user.uid;
      }
      if (uid) {
        if (force) await auth.currentUser.getIdToken(true);
        authRetryAt = 0;
        lastAuthFailure = null;
        writeAuthDisabledError(null);
        writeCachedAuthUid(uid);
        emitAuthState({ uid, status: 'authenticated', error: '' });
      }
      return { uid, authenticated: Boolean(uid) };
    } catch (err) {
      const code = err?.code || 'auth/unknown';
      const isConfigDisabled =
        code === 'auth/configuration-not-found' ||
        code === 'auth/operation-not-allowed' ||
        code === 'auth/admin-restricted-operation';
      if (isConfigDisabled) writeAuthDisabledError(code);
      authRetryAt = Date.now() + (code === 'auth/network-request-failed' ? 8_000 : isConfigDisabled ? AUTH_DISABLED_TTL_MS : 60_000);
      const cached = getCachedAuthUid();
      emitAuthState({
        uid: cached,
        status: 'error',
        error: code || err?.message || 'Auth failed'
      });
      lastAuthFailure = { uid: cached, authenticated: false, error: code };
      return lastAuthFailure;
    } finally {
      authInitPromise = null;
    }
  })();

  return authInitPromise;
}

export async function getFirebaseIdToken(forceRefresh = false) {
  if (!isFirebaseAuthConfigured()) return null;
  try {
    const app = getFirebaseAppInstance();
    const auth = getSessionAuth(app);
    if (!auth.currentUser) {
      await ensureFirebaseAuth();
    }
    if (!auth.currentUser) return null;
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function getFirebaseAuthCredentials(forceRefresh = false) {
  if (!isFirebaseAuthConfigured()) return { idToken: '', refreshToken: '', expiresAt: 0 };
  try {
    const app = getFirebaseAppInstance();
    const auth = getSessionAuth(app);
    if (!auth.currentUser) {
      await ensureFirebaseAuth();
    }
    const user = auth.currentUser;
    if (!user) return { idToken: '', refreshToken: '', expiresAt: 0 };
    const tokenRes = await user.getIdTokenResult(forceRefresh);
    const expiresAt = tokenRes?.expirationTime ? Date.parse(tokenRes.expirationTime) || 0 : 0;
    return {
      idToken: tokenRes?.token || '',
      refreshToken: user.refreshToken || '',
      expiresAt
    };
  } catch {
    return { idToken: '', refreshToken: '', expiresAt: 0 };
  }
}

export function subscribeIdTokenChanges(cb) {
  const app = getFirebaseAppInstance();
  if (!app) return () => {};
  try {
    const auth = getSessionAuth(app);
    return onIdTokenChanged(auth, async (user) => {
      if (!user) {
        // Explicitly clear native background credentials on sign-out.
        cb({ idToken: '', refreshToken: '', expiresAt: 0, clear: true });
        return;
      }
      try {
        const res = await user.getIdTokenResult(false);
        cb({
          idToken: res?.token || '',
          refreshToken: user.refreshToken || '',
          expiresAt: res?.expirationTime ? Date.parse(res.expirationTime) || 0 : 0
        });
      } catch {
        // Ignore transient token read error
      }
    });
  } catch {
    return () => {};
  }
}

/**
 * Generates a cryptographically strong random device identifier.
 */
export function generateSecureDeviceId(prefix = 'dev') {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}-${hex}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}
