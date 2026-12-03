import { initializeApp, getApps } from 'firebase/app';
import { getAuth, onAuthStateChanged, onIdTokenChanged, signInAnonymously } from 'firebase/auth';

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

let authInitPromise = null;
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

function emitAuthState(next) {
  lastAuthState = { ...lastAuthState, ...next };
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
    const auth = getAuth(app);
    return onAuthStateChanged(auth, (user) => {
      if (user?.uid) {
        writeCachedAuthUid(user.uid);
        emitAuthState({ uid: user.uid, status: 'authenticated', error: '' });
      }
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
export async function ensureFirebaseAuth() {
  if (!isFirebaseAuthConfigured()) {
    emitAuthState({ status: 'unconfigured' });
    return { uid: null, authenticated: false, reason: 'unconfigured' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = getCachedAuthUid();
    emitAuthState({ uid: cached, status: 'offline' });
    return { uid: cached, authenticated: false, reason: 'offline' };
  }

  const app = getFirebaseAppInstance();
  const auth = getAuth(app);
  if (auth.currentUser?.uid) {
    writeCachedAuthUid(auth.currentUser.uid);
    emitAuthState({ uid: auth.currentUser.uid, status: 'authenticated', error: '' });
    return { uid: auth.currentUser.uid, authenticated: true };
  }

  if (authInitPromise) return authInitPromise;

  authInitPromise = (async () => {
    emitAuthState({ status: 'authenticating', error: '' });
    try {
      const cred = await signInAnonymously(auth);
      const uid = cred?.user?.uid || null;
      if (uid) {
        writeCachedAuthUid(uid);
        emitAuthState({ uid, status: 'authenticated', error: '' });
      }
      return { uid, authenticated: Boolean(uid) };
    } catch (err) {
      const code = err?.code || '';
      const cached = getCachedAuthUid();
      emitAuthState({
        uid: cached,
        status: 'error',
        error: code || err?.message || 'Auth failed'
      });
      return { uid: cached, authenticated: false, error: code || err?.message };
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
    const auth = getAuth(app);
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
    const auth = getAuth(app);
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
    const auth = getAuth(app);
    return onIdTokenChanged(auth, async (user) => {
      if (!user) return;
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
