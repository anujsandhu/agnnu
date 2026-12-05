import { fetchAppApi, resolveAppApiUrl } from './appApi.js';
import { initializeApp, getApps } from 'firebase/app';
import { ensureFirebaseAuth, getAuthFailureMessage, getFirebaseIdToken } from './auth.js';
import { getNavigatorOnline } from '../utils/network.js';
import { getIstDateKey } from '../utils/istTime.js';
import { normalizeNotificationTarget } from '../utils/notificationTargets.js';
import {
  buildOwnedTelemetryPayload,
  isPoisonedPartnerEntry,
  shouldClearPoisonedPartnerEntry
} from '../utils/locationOwnership.js';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: (import.meta.env?.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env?.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env?.VITE_FIREBASE_APP_ID || '').trim()
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseProjectId() {
  return firebaseConfig.projectId || '';
}

export function getFirebaseRestConfig() {
  return {
    projectId: firebaseConfig.projectId || '',
    apiKey: firebaseConfig.apiKey || ''
  };
}

let firestoreStatus = {
  status: isFirebaseConfigured() ? 'connecting' : 'local',
  error: ''
};
const firestoreStatusListeners = new Set();

function setFirestoreStatus(next) {
  if (
    firestoreStatus.status === next.status &&
    firestoreStatus.error === next.error
  ) {
    return;
  }
  firestoreStatus = next;
  firestoreStatusListeners.forEach((fn) => fn(firestoreStatus));
}

export function subscribeFirestoreStatus(cb) {
  firestoreStatusListeners.add(cb);
  cb(firestoreStatus);
  return () => {
    firestoreStatusListeners.delete(cb);
  };
}

let cachedDb = null;

function getDb() {
  if (!isFirebaseConfigured()) return null;
  if (cachedDb) return cachedDb;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const emulator = import.meta.env?.DEV && /^127\.0\.0\.1:(\d+)$/.exec(import.meta.env?.VITE_FIRESTORE_EMULATOR_HOST || '');
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      cachedDb = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
        experimentalAutoDetectLongPolling: true
      });
      if (emulator) connectFirestoreEmulator(cachedDb, '127.0.0.1', Number(emulator[1]));
      return cachedDb;
    } catch {
      // Fallback if already initialized or persistence blocked
    }
  }
  cachedDb = getFirestore(app);
  if (emulator) connectFirestoreEmulator(cachedDb, '127.0.0.1', Number(emulator[1]));
  return cachedDb;
}

export function getFirestoreDb() {
  return getDb();
}

function resolvePairApiUrl() {
  return resolveAppApiUrl(import.meta.env?.VITE_PAIR_API_URL, '/api/pair');
}

let coupleAccess = { status: isFirebaseConfigured() ? 'connecting' : 'local' };
let coupleAccessRequest;
let retryCoupleAccessAt = 0;
const coupleAccessListeners = new Set();

export function getCoupleAccess() {
  return coupleAccess;
}

export function subscribeCoupleAccess(listener) {
  coupleAccessListeners.add(listener);
  listener(coupleAccess);
  return () => coupleAccessListeners.delete(listener);
}

function publishCoupleAccess(next) {
  if (next.status === coupleAccess.status && next.uid === coupleAccess.uid && next.role === coupleAccess.role && next.error === coupleAccess.error) return;
  coupleAccess = next;
  coupleAccessListeners.forEach((listener) => listener(next));
}

export async function verifyCoupleAccess({ force = false } = {}) {
  if (!isFirebaseConfigured() || !getNavigatorOnline()) return coupleAccess;
  if (coupleAccessRequest) {
    const pending = await coupleAccessRequest;
    if (!force || pending.status === 'ready') return pending;
  }
  if (!force && (coupleAccess.status === 'ready' || Date.now() < retryCoupleAccessAt)) return coupleAccess;

  coupleAccessRequest = (async () => {
    const auth = await ensureFirebaseAuth({ force });
    if (!auth.authenticated) {
      if (auth.reason === 'offline' || auth.error === 'auth/network-request-failed') {
        retryCoupleAccessAt = Date.now() + 8_000;
        return coupleAccess;
      }
      const isAuthDisabled =
        auth.error === 'auth/configuration-not-found' ||
        auth.error === 'auth/operation-not-allowed' ||
        auth.error === 'auth/admin-restricted-operation';
      if (isAuthDisabled && getDb()) {
        try {
          const isEmulator = Boolean(import.meta.env?.DEV && import.meta.env?.VITE_FIRESTORE_EMULATOR_HOST);
          let probeAllowed = false;
          if (!isEmulator && firebaseConfig.projectId && firebaseConfig.apiKey && typeof fetch === 'function') {
            const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/(default)/documents/appSettings/coupleSignals?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
            const res = await fetch(url);
            probeAllowed = res.ok || res.status === 404;
          } else {
            await getDocFromServer(doc(getDb(), ...COUPLE_SIGNAL_DOC_PATH));
            probeAllowed = true;
          }
          if (probeAllowed) {
            publishCoupleAccess({ status: 'ready', uid: null, role: null, legacyOpen: true });
            retryCoupleAccessAt = Date.now() + 60_000;
            return coupleAccess;
          }
        } catch (probeErr) {
          const probeCode = String(probeErr?.code || '').toLowerCase();
          if (probeCode === 'unavailable' || probeCode === 'deadline-exceeded' || probeCode === 'aborted') {
            publishCoupleAccess({ status: 'connecting' });
            retryCoupleAccessAt = Date.now() + 8_000;
            return coupleAccess;
          }
        }
      }
      retryCoupleAccessAt = Date.now() + 12_000;
      publishCoupleAccess({ status: 'blocked', reason: 'authentication', error: getAuthFailureMessage(auth.error) });
      return coupleAccess;
    }
    try {
      // Membership is server-controlled and may be granted by /api/pair while the app is open.
      const memberRef = doc(getDb(), 'coupleMembers', auth.uid);
      const membership = await getDocFromServer(memberRef);
      const role = membership.data()?.role;
      if (role === 'anuj' || role === 'anvesha') {
        publishCoupleAccess({ status: 'ready', uid: auth.uid, role });
      } else {
        publishCoupleAccess({ status: 'blocked', reason: 'membership', error: 'This sign-in has no cloud pairing record. Check the device’s pairing in Settings.' });
      }
    } catch (error) {
      const code = String(error?.code || '').toLowerCase();
      const isTransient =
        !getNavigatorOnline() ||
        code === 'unavailable' ||
        code === 'deadline-exceeded' ||
        code === 'aborted' ||
        code === 'resource-exhausted';
      if (isTransient) {
        try {
          const cached = await getDoc(doc(getDb(), 'coupleMembers', auth.uid));
          const cachedRole = cached.data()?.role;
          if (cachedRole === 'anuj' || cachedRole === 'anvesha') {
            publishCoupleAccess({ status: 'ready', uid: auth.uid, role: cachedRole });
            retryCoupleAccessAt = Date.now() + 8_000;
            return coupleAccess;
          }
        } catch {
          // Ignore cache fallback error
        }
        if (coupleAccess.status === 'ready' && coupleAccess.uid === auth.uid) {
          retryCoupleAccessAt = Date.now() + 8_000;
          return coupleAccess;
        }
        publishCoupleAccess({ status: 'connecting' });
        retryCoupleAccessAt = Date.now() + 8_000;
        return coupleAccess;
      }
      const detail = import.meta.env?.DEV && import.meta.env?.VITE_FIRESTORE_EMULATOR_HOST ? ` (${error.code || error.message})` : '';
      publishCoupleAccess({ status: 'blocked', error: `Unable to verify this device’s cloud access.${detail}` });
    }
    retryCoupleAccessAt = Date.now() + 12_000;
    return coupleAccess;
  })().finally(() => { coupleAccessRequest = undefined; });
  return coupleAccessRequest;
}

export function onCoupleSnapshot(reference, onValue, onError = () => {}) {
  let stop;
  let timer;
  let generation = 0;

  function reset() {
    generation++;
    clearTimeout(timer);
    stop?.();
    stop = undefined;
  }

  const unsubscribe = subscribeCoupleAccess((access) => {
    reset();
    if (access.status === 'blocked') onError(new Error(access.error));
    if (access.status !== 'ready') return;
    const current = generation;
    let delay = 2000;
    function listen() {
      stop = onSnapshot(reference, { includeMetadataChanges: true }, (snapshot) => {
        if (current !== generation) return;
        if (!snapshot.metadata.fromCache) delay = 2000;
        if (snapshot.metadata.fromCache && (snapshot.empty || (typeof snapshot.exists === 'function' && !snapshot.exists()))) return;
        onValue(snapshot);
      }, async (error) => {
        if (current !== generation) return;
        onError(error);
        if (!['permission-denied', 'unauthenticated'].includes(error.code)) return;
        // Only the membership check can establish that access to the whole couple was lost.
        // Firestore terminates the denied listener, so retry that listener independently.
        const verified = await verifyCoupleAccess({ force: true }).catch(() => null);
        if (current !== generation || (verified && verified.status !== 'ready')) return;
        timer = setTimeout(listen, delay);
        delay = Math.min(delay * 2, 120000);
      });
    }
    listen();
  });
  return () => {
    unsubscribe();
    reset();
  };
}

const PORTRAITS_COL = 'portraits';
const CHECKINS_COL = 'dailyCheckins';
const BUCKET_COL = 'bucketList';
const NOTES_COL = 'loveNotes';
const OCCASIONS_COL = 'specialDates';
const DAILY_ANSWERS_COL = 'dailyAnswers';
const DEFAULT_PAGE_LIMIT = 150;
const LOCK_DOC_PATH = ['appSettings', 'lock'];
const COUPLE_DOC_PATH = ['appSettings', 'coupleLive'];
const COUPLE_SIGNAL_DOC_PATH = ['appSettings', 'coupleSignals'];
const APP_RELEASE_DOC_PATH = ['appSettings', 'appRelease'];

// Local persistence + cross-tab BroadcastChannel fallback when Firebase isn't configured yet
const LOCAL_KEYS = {
  checkins: 'anvesha_daily_checkins_v1',
  bucket: 'anvesha_bucket_list_v1',
  notes: 'anvesha_love_notes_v1',
  occasions: 'anvesha_special_dates_v1',
  couple: 'anvesha_couple_state_v1',
  portraits: 'anvesha_remote_portraits_v1',
  deletedSeeds: 'anvesha_deleted_seeds_v1'
};

const seedRefreshListeners = {
  bucket: new Set(),
  notes: new Set()
};

function readDeletedSeeds() {
  const local = readLocal(LOCAL_KEYS.deletedSeeds, {});
  const couple = readLocal(LOCAL_KEYS.couple, {});
  const remote = couple?.deletedSeedIds || {};
  return {
    bucket: { ...(remote.bucket || {}), ...(local.bucket || {}) },
    notes: { ...(remote.notes || {}), ...(local.notes || {}) },
    bucketTouched: Boolean(remote.bucketTouched || local.bucketTouched),
    notesTouched: Boolean(remote.notesTouched || local.notesTouched)
  };
}

function markDeletedSeedLocal(kind, id) {
  const cur = readLocal(LOCAL_KEYS.deletedSeeds, {});
  const next = {
    ...cur,
    [kind]: { ...(cur[kind] || {}), [id]: true },
    [`${kind}Touched`]: true
  };
  saveLocalQuiet(LOCAL_KEYS.deletedSeeds, next);
  seedRefreshListeners[kind]?.forEach((fn) => fn());
}

function markCollectionTouchedLocal(kind) {
  const cur = readLocal(LOCAL_KEYS.deletedSeeds, {});
  if (cur[`${kind}Touched`]) return;
  saveLocalQuiet(LOCAL_KEYS.deletedSeeds, { ...cur, [`${kind}Touched`]: true });
}

function saveLocalQuiet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota
  }
}

const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('anvesha_couple_live') : null;
bc?.unref?.();
const localListeners = new Map();

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota
  }
  const set = localListeners.get(key);
  if (set) set.forEach((fn) => fn(value));
  bc?.postMessage({ key, value });
}

if (bc) {
  bc.onmessage = (e) => {
    const { key, value } = e.data || {};
    const set = localListeners.get(key);
    if (set) set.forEach((fn) => fn(value));
  };
}

function subscribeLocal(key, fallback, cb) {
  if (!localListeners.has(key)) localListeners.set(key, new Set());
  localListeners.get(key).add(cb);
  cb(readLocal(key, fallback));
  return () => {
    localListeners.get(key)?.delete(cb);
  };
}

// ---------- Portraits & Shared Album ----------
export async function fetchFirestorePortraits({ limitCount = DEFAULT_PAGE_LIMIT } = {}) {
  const db = getDb();
  if (!db) return [];
  const q = query(collection(db, PORTRAITS_COL), orderBy('createdAt', 'desc'), limit(limitCount));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
}

export async function fetchMoreFirestorePortraits({ beforeCreatedAt, pageSize = 80 } = {}) {
  const db = getDb();
  if (!db || !beforeCreatedAt) return [];
  const q = query(
    collection(db, PORTRAITS_COL),
    orderBy('createdAt', 'desc'),
    startAfter(beforeCreatedAt),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
}

export function getCachedPortraitsMeta() {
  return readLocal(LOCAL_KEYS.portraits, []);
}

export function subscribeFirestorePortraits(cb, { limitCount = DEFAULT_PAGE_LIMIT } = {}) {
  const db = getDb();
  if (!db) {
    cb(readLocal(LOCAL_KEYS.portraits, []));
    return () => {};
  }
  const q = query(collection(db, PORTRAITS_COL), orderBy('createdAt', 'desc'), limit(limitCount));
  return onCoupleSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
      saveLocalQuiet(LOCAL_KEYS.portraits, list);
      cb(list);
    },
    () => cb(readLocal(LOCAL_KEYS.portraits, []))
  );
}

export async function saveFirestorePortrait(record) {
  const db = getDb();
  if (!db) return false;
  await setDoc(doc(db, PORTRAITS_COL, record.id), {
    label: record.label,
    ...(record.dailyDateKey ? { dailyDateKey: record.dailyDateKey, dailySlot: record.dailySlot || 'morning' } : {}),
    caption: record.caption || '',
    uploadedBy: record.uploadedBy || 'anuj',
    liked: Boolean(record.liked),
    imageUrl: record.imageUrl,
    cloudinaryPublicId: record.cloudinaryPublicId || null,
    width: Number(record.width) || null,
    height: Number(record.height) || null,
    bytes: Number(record.bytes) || null,
    filterLabel: record.filterLabel ? String(record.filterLabel).slice(0, 40) : '',
    createdAt: record.createdAt || Date.now(),
    focal: record.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
  });
  return true;
}

export async function toggleFirestorePortraitLike(id, nextLiked) {
  const db = getDb();
  if (!db) return false;
  await updateDoc(doc(db, PORTRAITS_COL, id), { liked: nextLiked });
  return true;
}

export async function deleteFirestorePortrait(id) {
  const db = getDb();
  if (!db) return false;
  await deleteDoc(doc(db, PORTRAITS_COL, id));
  return true;
}

// ---------- App Lock ----------
export async function fetchRemoteLockHash() {
  const db = getDb();
  if (!db) return null;
  const snap = await getDoc(doc(db, ...LOCK_DOC_PATH));
  if (!snap.exists()) return null;
  return snap.data()?.pinHash || null;
}

export async function saveRemoteLockHash(pinHash) {
  const db = getDb();
  if (!db) return false;
  await setDoc(doc(db, ...LOCK_DOC_PATH), { pinHash, updatedAt: Date.now() });
  return true;
}

// ---------- Mandatory Daily Morning & Evening Photo Check-Ins ----------
export function getCachedCheckins() {
  return readLocal(LOCAL_KEYS.checkins, []);
}

export function subscribeDailyCheckins(cb, { limitCount = 365 } = {}) {
  const db = getDb();
  if (!db) return subscribeLocal(LOCAL_KEYS.checkins, [], cb);

  const q = query(collection(db, CHECKINS_COL), orderBy('dateKey', 'desc'), limit(limitCount));
  return onCoupleSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      saveLocalQuiet(LOCAL_KEYS.checkins, list);
      cb(list);
    },
    () => cb(readLocal(LOCAL_KEYS.checkins, []))
  );
}

export async function fetchMoreDailyCheckins({ beforeDateKey, pageSize = 180 } = {}) {
  const db = getDb();
  if (!db || !beforeDateKey) return [];
  const q = query(
    collection(db, CHECKINS_COL),
    orderBy('dateKey', 'desc'),
    startAfter(beforeDateKey),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function submitDailyCheckin({ dateKey, slot, who, imageUrl, note = '' }) {
  const entry = {
    imageUrl,
    note: note.trim(),
    at: Date.now()
  };

  const db = getDb();
  if (!db) {
    const list = readLocal(LOCAL_KEYS.checkins, []);
    const existingIdx = list.findIndex((item) => item.dateKey === dateKey);
    const nextDoc = existingIdx >= 0
      ? {
          ...list[existingIdx],
          [slot]: { ...(list[existingIdx][slot] || {}), [who]: entry },
          updatedAt: Date.now()
        }
      : {
          id: dateKey,
          dateKey,
          morning: slot === 'morning' ? { [who]: entry } : {},
          evening: slot === 'evening' ? { [who]: entry } : {},
          updatedAt: Date.now()
        };
    const nextList = existingIdx >= 0
      ? list.map((item, i) => (i === existingIdx ? nextDoc : item))
      : [nextDoc, ...list].slice(0, 30);
    writeLocal(LOCAL_KEYS.checkins, nextList);
    return entry;
  }

  await setDoc(
    doc(db, CHECKINS_COL, dateKey),
    {
      dateKey,
      [slot]: { [who]: entry },
      updatedAt: Date.now()
    },
    { merge: true }
  );
  return entry;
}

// ---------- Couple Mood, Live Touch Pings, Live Locations, Wallpaper & Secret Whispers ----------
const DEFAULT_COUPLE_STATE = {
  moods: {
    anuj: 'Missing you 🤍',
    anvesha: 'Happy 😊'
  },
  locations: {
    anuj: null,
    anvesha: null
  },
  presence: {
    anuj: null,
    anvesha: null
  },
  deviceStatus: {
    anuj: null,
    anvesha: null
  },
  profiles: {
    anuj: {
      displayName: 'Anuj',
      username: 'anuj_18nov',
      avatarUrl: null,
      updatedAt: 0
    },
    anvesha: {
      displayName: 'Anvesha',
      username: 'anvesha_18nov',
      avatarUrl: null,
      updatedAt: 0
    }
  },
  dailyAnswers: {},
  wallpaper: {
    id: 'velvet-crimson',
    customUrl: null,
    updatedBy: 'anuj',
    updatedAt: 0
  },
  secretWhisper: {
    id: 'w-default',
    from: 'anuj',
    text: 'No matter how late it gets, you are always my favorite thought.',
    createdAt: Date.parse('2026-11-18T23:30:00+05:30')
  },
  whisperHistory: [],
  lastPing: null,
  connectionMessages: {},
  lastAiPush: null,
  lastActivity: null,
  studyProgress: {
    anuj: null,
    anvesha: null
  },
  studyChallenges: [],
  activeAlarm: null,
  songOfTheDay: null,
  songsByPartner: { anuj: null, anvesha: null },
  customMoods: null,
  customQuickNotes: null,
  pairing: null,
  chatRetention: {
    days: 1,
    updatedBy: 'anuj',
    updatedAt: 0
  },
  whisperClearedAt: 0,
  whisperReactions: {},
  typing: {
    anuj: null,
    anvesha: null
  }
};

function pickNewerEntry(sigEntry, liveEntry, tsKey) {
  if (!sigEntry) return liveEntry ?? null;
  if (!liveEntry) return sigEntry;
  return (sigEntry[tsKey] || 0) >= (liveEntry[tsKey] || 0) ? sigEntry : liveEntry;
}

function mergeConnectionMessages(live, signals) {
  const messages = {};
  for (const state of [live, signals]) {
    const legacy = state.lastPing;
    for (const role of ['anuj', 'anvesha']) {
      const stored = state.connectionMessages?.[role];
      const fallback = legacy?.from === role && (!legacy.destination || legacy.destination.target === 'connection')
        ? legacy
        : null;
      const message = pickNewerEntry(stored, fallback, 'at');
      if (message?.kind) messages[role] = pickNewerEntry(message, messages[role], 'at');
    }
  }
  return messages;
}

function getEntryTs(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  return Number(entry.pairedAt || entry.updatedAt || entry.lastSeenAt || entry.at || entry.createdAt || 0);
}

function pickNewerByAnyTs(sigEntry, liveEntry) {
  if (!sigEntry) return liveEntry ?? null;
  if (!liveEntry) return sigEntry;
  return getEntryTs(sigEntry) >= getEntryTs(liveEntry) ? sigEntry : liveEntry;
}

export function filterCurrentDailyQuestionEntries(map = {}, todayKey = getIstDateKey()) {
  if (!map || typeof map !== 'object') return {};
  const val = map[todayKey];
  return val !== undefined ? { [todayKey]: val } : {};
}

export function mergeDailyAnswers(liveAnswers = {}, sigAnswers = {}, todayKey = getIstDateKey()) {
  const mergedDay = {
    ...(liveAnswers?.[todayKey] || {}),
    ...(sigAnswers?.[todayKey] || {})
  };
  if (!mergedDay.anuj && !mergedDay.anvesha) return {};
  return {
    [todayKey]: {
      ...(mergedDay.anuj ? { anuj: mergedDay.anuj } : {}),
      ...(mergedDay.anvesha ? { anvesha: mergedDay.anvesha } : {})
    }
  };
}

function mergeDailyMomentHistory(todayKey, ...sources) {
  const moments = {};
  for (const source of sources) {
    for (const [dayKey, moment] of Object.entries(source || {})) {
      moments[dayKey] = { ...moments[dayKey], ...moment };
    }
  }
  const days = Object.keys(moments)
    .filter((dayKey) => dayKey <= todayKey && (moments[dayKey]?.anuj || moments[dayKey]?.anvesha))
    .sort()
    .slice(-2);
  return Object.fromEntries(days.map((dayKey) => [dayKey, moments[dayKey]]));
}

function getDailyMomentsFromState(state) {
  const moments = { ...state.dailyMomentHistory };
  for (const [dayKey, answer] of Object.entries(state.dailyAnswers || {})) {
    const question = answer?.question || moments[dayKey]?.question || state.customQuestions?.[dayKey];
    moments[dayKey] = { ...moments[dayKey], ...answer, ...(question ? { question } : {}) };
  }
  return moments;
}

function pickNewerPartnerMap(sigMap, liveMap, tsKey) {
  const keys = ['anuj', 'anvesha'];
  const out = {};
  for (const k of keys) {
    out[k] = pickNewerEntry(sigMap?.[k], liveMap?.[k], tsKey);
  }
  return out;
}

function normalizeWhisperEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const text = typeof entry.text === 'string' ? entry.text.trim() : '';
  if (!text) return null;
  const ts = getEntryTs(entry);
  const from = entry.from || 'anuj';
  const id = entry.id || `w-${ts || 0}-${from}`;
  return {
    ...entry,
    id,
    from,
    text,
    at: entry.at || ts || 0,
    createdAt: entry.createdAt || ts || 0
  };
}

export function mergeWhisperHistory(liveData = {}, signalData = {}) {
  const clearedAt = Math.max(
    Number(liveData?.whisperClearedAt || 0),
    Number(signalData?.whisperClearedAt || 0)
  );
  const candidates = [
    ...(Array.isArray(liveData?.whisperHistory) ? liveData.whisperHistory : []),
    ...(Array.isArray(signalData?.whisperHistory) ? signalData.whisperHistory : []),
    liveData?.secretWhisper,
    signalData?.secretWhisper
  ];
  const byId = new Map();
  for (const raw of candidates) {
    const item = normalizeWhisperEntry(raw);
    if (!item) continue;
    if (clearedAt > 0 && item.id !== 'w-default' && getEntryTs(item) <= clearedAt) continue;
    const prev = byId.get(item.id);
    if (!prev || getEntryTs(item) >= getEntryTs(prev)) {
      byId.set(item.id, item);
    }
  }
  let items = Array.from(byId.values());
  if (items.some((w) => w.id !== 'w-default')) {
    items = items.filter((w) => w.id !== 'w-default');
  }
  items.sort((a, b) => getEntryTs(a) - getEntryTs(b));
  return items.slice(-300);
}

function mergeWhisperReactions(liveMap = {}, signalMap = {}) {
  const keys = new Set([...Object.keys(liveMap || {}), ...Object.keys(signalMap || {})]);
  const out = {};
  for (const msgId of keys) {
    const combined = { ...(liveMap?.[msgId] || {}), ...(signalMap?.[msgId] || {}) };
    if (Object.keys(combined).length > 0) {
      out[msgId] = combined;
    }
  }
  return out;
}

function mergeStudyChallenges(liveList = [], sigList = []) {
  const byId = new Map();
  for (const item of [...(Array.isArray(liveList) ? liveList : []), ...(Array.isArray(sigList) ? sigList : [])]) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      continue;
    }
    const deletedAt = Math.max(Number(prev.deletedAt) || 0, Number(item.deletedAt) || 0);
    const mergedAttempts = { ...(prev.attempts || {}), ...(item.attempts || {}) };
    for (const role of ['anuj', 'anvesha']) {
      const a = prev.attempts?.[role];
      const b = item.attempts?.[role];
      if (a && b) {
        mergedAttempts[role] = (Number(b.completedAt) || 0) >= (Number(a.completedAt) || 0) ? b : a;
      }
    }
    byId.set(item.id, {
      ...(Number(item.createdAt) >= Number(prev.createdAt) ? item : prev),
      attempts: mergedAttempts,
      ...(deletedAt > 0 ? { deletedAt } : {})
    });
  }
  return [...byId.values()]
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    .slice(0, 24);
}

function mergePartnerSongs(live, signals = {}) {
  const songs = pickNewerPartnerMap(signals.songsByPartner, live.songsByPartner, 'updatedAt');
  for (const legacy of [signals.songOfTheDay, live.songOfTheDay]) {
    if (!legacy) continue;
    const owner = legacy.addedBy || 'anuj';
    if (owner === 'anuj' || owner === 'anvesha') {
      songs[owner] = pickNewerEntry(songs[owner], legacy, 'updatedAt');
    }
  }
  return songs;
}

export function mergeCoupleState(liveData, signalData) {
  const safeLive = liveData || {};
  const safeSig = signalData || {};
  const sigAlarmCleared = safeSig.activeAlarm === null && (safeSig.activeAlarmClearedAt || 0) >= (safeLive.activeAlarm?.at || 0);
  const activeAlarm = sigAlarmCleared
    ? null
    : pickNewerEntry(safeSig.activeAlarm, safeLive.activeAlarm, 'at');
  const whisperHistory = mergeWhisperHistory(safeLive, safeSig);
  const whisperClearedAt = Math.max(Number(safeLive.whisperClearedAt || 0), Number(safeSig.whisperClearedAt || 0));
  const rawLatest = whisperHistory[whisperHistory.length - 1]
    || pickNewerByAnyTs(safeSig.secretWhisper, safeLive.secretWhisper);
  const latestWhisper = (rawLatest && (!whisperClearedAt || getEntryTs(rawLatest) > whisperClearedAt))
    ? rawLatest
    : { ...DEFAULT_COUPLE_STATE.secretWhisper, id: 'w-default', text: whisperClearedAt ? '' : DEFAULT_COUPLE_STATE.secretWhisper.text };
  const chatRetention = pickNewerEntry(safeSig.chatRetention, safeLive.chatRetention, 'updatedAt')
    || DEFAULT_COUPLE_STATE.chatRetention;

  return {
    ...DEFAULT_COUPLE_STATE,
    ...safeLive,
    moods: { ...DEFAULT_COUPLE_STATE.moods, ...(safeLive.moods || {}), ...(safeSig.moods || {}) },
    locations: pickNewerPartnerMap(safeSig.locations, safeLive.locations, 'updatedAt'),
    presence: pickNewerPartnerMap(safeSig.presence, safeLive.presence, 'lastSeenAt'),
    deviceStatus: pickNewerPartnerMap(safeSig.deviceStatus, safeLive.deviceStatus, 'updatedAt'),
    typing: pickNewerPartnerMap(safeSig.typing, safeLive.typing, 'at'),
    lastPing: pickNewerEntry(safeSig.lastPing, safeLive.lastPing, 'at'),
    connectionMessages: mergeConnectionMessages(safeLive, safeSig),
    lastAiPush: pickNewerEntry(safeSig.lastAiPush, safeLive.lastAiPush, 'at'),
    lastActivity: pickNewerEntry(safeSig.lastActivity, safeLive.lastActivity, 'at'),
    studyProgress: pickNewerPartnerMap(safeSig.studyProgress, safeLive.studyProgress, 'updatedAt'),
    studyChallenges: mergeStudyChallenges(safeLive.studyChallenges, safeSig.studyChallenges),
    activeAlarm,
    songOfTheDay: pickNewerEntry(safeSig.songOfTheDay, safeLive.songOfTheDay, 'updatedAt') || null,
    songsByPartner: mergePartnerSongs(safeLive, safeSig),
    secretWhisper: latestWhisper,
    whisperHistory,
    chatRetention,
    whisperClearedAt,
    whisperReactions: mergeWhisperReactions(safeLive.whisperReactions, safeSig.whisperReactions),
    wallpaper: pickNewerEntry(safeSig.wallpaper, safeLive.wallpaper, 'updatedAt') || DEFAULT_COUPLE_STATE.wallpaper,
    dailyAnswers: mergeDailyAnswers(safeLive.dailyAnswers, safeSig.dailyAnswers, getIstDateKey()),
    dailyMomentHistory: mergeDailyMomentHistory(
      getIstDateKey(), getDailyMomentsFromState(safeLive), getDailyMomentsFromState(safeSig)
    ),
    customQuestions: filterCurrentDailyQuestionEntries(
      { ...(safeLive.customQuestions || {}), ...(safeSig.customQuestions || {}) },
      getIstDateKey()
    ),
    customMoods: Array.isArray(safeLive.customMoods) ? safeLive.customMoods : null,
    customQuickNotes: Array.isArray(safeLive.customQuickNotes) ? safeLive.customQuickNotes : null,
    pairing: pickNewerEntry(safeSig.pairing, safeLive.pairing, 'pairedAt') || pickNewerEntry(safeSig.pairing, safeLive.pairing, 'createdAt'),
    profiles: {
      anuj: { ...DEFAULT_COUPLE_STATE.profiles.anuj, ...(safeLive.profiles?.anuj || {}), ...(safeSig.profiles?.anuj || {}) },
      anvesha: { ...DEFAULT_COUPLE_STATE.profiles.anvesha, ...(safeLive.profiles?.anvesha || {}), ...(safeSig.profiles?.anvesha || {}) }
    }
  };
}

/**
 * Resolves previously paired partner identity for a known deviceId across versions.
 */
export function detectDeviceBindingFromState(coupleState, deviceId) {
  if (!coupleState || !deviceId) return null;
  for (const who of ['anuj', 'anvesha']) {
    if (coupleState?.presence?.[who]?.deviceId === deviceId) {
      return { me: who, pairingCode: coupleState?.pairing?.code || '' };
    }
  }
  const p = coupleState?.pairing;
  if (p?.hostDeviceId === deviceId && (p.hostId === 'anuj' || p.hostId === 'anvesha')) {
    return { me: p.hostId, pairingCode: p.code || '' };
  }
  if (p?.partnerDeviceId === deviceId && (p.partnerId === 'anuj' || p.partnerId === 'anvesha')) {
    return { me: p.partnerId, pairingCode: p.code || '' };
  }
  return null;
}

export function getCachedCoupleState() {
  return mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
}

function mirrorSignalToLegacy(db, patch) {
  // Keep older installed builds on coupleLive synced in background with zero latency penalty
  setDoc(doc(db, ...COUPLE_DOC_PATH), patch, { merge: true }).catch(() => {});
}

export function normalizeUsername(raw = '') {
  return String(raw)
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function subscribeCoupleState(cb) {
  const db = getDb();
  if (!db) {
    return subscribeLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE, (data) => cb(mergeCoupleState(data)));
  }

  let latestLive = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  let latestSignals = latestLive;
  let latestDailyAnswers = latestLive.dailyMomentHistory || latestLive.dailyAnswers || {};
  let gotAny = false;
  let lastSnapshot;

  const emit = () => {
    if (!gotAny) return;
    const baseMerged = mergeCoupleState(latestLive, latestSignals);
    latestDailyAnswers = Object.fromEntries(Object.entries(latestDailyAnswers).map(([dayKey, moment]) => [
      dayKey,
      moment.question || !latestLive.customQuestions?.[dayKey]
        ? moment
        : { ...moment, question: latestLive.customQuestions[dayKey] }
    ]));
    const merged = {
      ...baseMerged,
      dailyAnswers: mergeDailyAnswers(baseMerged.dailyAnswers, latestDailyAnswers),
      dailyMomentHistory: mergeDailyMomentHistory(
        getIstDateKey(), baseMerged.dailyMomentHistory, latestDailyAnswers
      )
    };
    const serialized = JSON.stringify(merged);
    if (serialized === lastSnapshot) return;
    lastSnapshot = serialized;
    try {
      localStorage.setItem(LOCAL_KEYS.couple, serialized);
    } catch {
      // Continue using live state when storage is full or unavailable.
    }
    cb(merged);
  };

  const unsubLive = onCoupleSnapshot(
    doc(db, ...COUPLE_DOC_PATH),
    (snap) => {
      if (!snap.metadata.fromCache) setFirestoreStatus({ status: 'connected', error: '' });
      latestLive = snap.exists() ? snap.data() : {};
      gotAny = true;
      emit();
      if (latestLive?.deletedSeedIds) {
        seedRefreshListeners.bucket.forEach((fn) => fn());
        seedRefreshListeners.notes.forEach((fn) => fn());
      }
    },
    (err) => {
      setFirestoreStatus({ status: 'error', error: err?.code || err?.message || 'sync-error' });
      gotAny = true;
      emit();
    }
  );

  // Tiny <1 KB doc for real-time pings, alarms, moods, GPS & presence
  const unsubSignals = onCoupleSnapshot(
    doc(db, ...COUPLE_SIGNAL_DOC_PATH),
    (snap) => {
      if (!snap.metadata.fromCache) setFirestoreStatus({ status: 'connected', error: '' });
      latestSignals = snap.exists() ? snap.data() : {};
      gotAny = true;
      emit();
    },
    (err) => {
      setFirestoreStatus({ status: 'error', error: err?.code || err?.message || 'signal-error' });
      gotAny = true;
      emit();
    }
  );

  // Keep the current and last answered prompt available across midnight and reloads.
  const unsubDailyAnswers = onCoupleSnapshot(
    query(collection(db, DAILY_ANSWERS_COL), orderBy('dayKey', 'desc'), limit(2)),
    (snap) => {
      const moments = Object.fromEntries(snap.docs.map((entry) => [entry.id, entry.data()]));
      latestDailyAnswers = mergeDailyMomentHistory(getIstDateKey(), latestDailyAnswers, moments);
      gotAny = true;
      emit();
    }
  );

  let midnightTimer;
  const scheduleDailyRollover = () => {
    const midnight = Date.parse(`${getIstDateKey()}T00:00:00+05:30`) + 86_400_000;
    midnightTimer = setTimeout(() => {
      emit();
      scheduleDailyRollover();
    }, Math.max(0, midnight - Date.now()));
  };
  scheduleDailyRollover();

  return () => {
    unsubLive?.();
    unsubSignals?.();
    unsubDailyAnswers?.();
    clearTimeout(midnightTimer);
  };
}

export async function updatePartnerMood(who, mood) {
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      moods: { ...(cur.moods || {}), [who]: mood }
    });
    return;
  }
  const patch = { moods: { [who]: mood } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
}

function isWrongPairedSlot(who) {
  return Boolean(
    coupleAccess.status === 'ready' &&
      (coupleAccess.role === 'anuj' || coupleAccess.role === 'anvesha') &&
      who !== coupleAccess.role
  );
}

export async function updatePartnerLocation(who, locationPayload) {
  if (!who || !locationPayload) return;
  if (isWrongPairedSlot(who)) return;
  const enriched = buildOwnedTelemetryPayload(locationPayload, {
    ownerRole: coupleAccess.role || who,
    uid: coupleAccess.uid || locationPayload.uid || null
  });
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      locations: { ...(cur.locations || {}), [who]: enriched }
    });
    return;
  }
  if (coupleAccess.status !== 'ready' || !getNavigatorOnline()) return;
  const patch = { locations: { [who]: enriched } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
}

export async function updatePartnerPresence(who, presencePayload) {
  if (!who || !presencePayload) return;
  if (isWrongPairedSlot(who)) return;
  const enriched = buildOwnedTelemetryPayload(presencePayload, {
    ownerRole: coupleAccess.role || who,
    uid: coupleAccess.uid || presencePayload.uid || null
  });
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      presence: { ...(cur.presence || {}), [who]: enriched }
    });
    return;
  }
  if (coupleAccess.status !== 'ready' || !getNavigatorOnline()) return;
  const patch = { presence: { [who]: enriched } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
}

export async function updatePartnerDeviceStatus(who, statusPayload) {
  if (!who || !statusPayload) return;
  if (isWrongPairedSlot(who)) return;
  const enriched = buildOwnedTelemetryPayload(statusPayload, {
    ownerRole: coupleAccess.role || who,
    uid: coupleAccess.uid || statusPayload.uid || null
  });
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      deviceStatus: { ...(cur.deviceStatus || {}), [who]: enriched }
    });
    return;
  }
  if (coupleAccess.status !== 'ready' || !getNavigatorOnline()) return;
  const patch = { deviceStatus: { [who]: enriched } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
}

/**
 * Purges location/presence/deviceStatus entries written to the partner's slot by
 * this device (e.g. if the user previously switched profiles on this phone).
 */
export async function clearPoisonedPartnerTelemetry(
  partnerRole,
  { myRole = null, myDeviceId = '', myUid = null, recoveredRoleMismatch = false } = {}
) {
  if (partnerRole !== 'anuj' && partnerRole !== 'anvesha') return false;
  const effectiveMyRole = myRole || coupleAccess.role || (partnerRole === 'anuj' ? 'anvesha' : 'anuj');
  const effectiveMyUid = myUid || coupleAccess.uid || null;
  let cleanedAny = false;

  // Clean local cached couple state immediately so UI never flashes stale own-device pins
  const curLocal = readLocal(LOCAL_KEYS.couple, null);
  if (curLocal && typeof curLocal === 'object') {
    const localPartnerPresSameDev = Boolean(
      myDeviceId && curLocal?.presence?.[partnerRole]?.deviceId === myDeviceId
    );
    const nextLocal = { ...curLocal };
    let localChanged = false;
    if (isPoisonedPartnerEntry(curLocal?.presence?.[partnerRole], {
      myRole: effectiveMyRole,
      myDeviceId,
      myUid: effectiveMyUid
    })) {
      nextLocal.presence = { ...(curLocal.presence || {}), [partnerRole]: null };
      localChanged = true;
    }
    if (shouldClearPoisonedPartnerEntry(curLocal?.locations?.[partnerRole], {
      myRole: effectiveMyRole,
      myDeviceId,
      myUid: effectiveMyUid,
      recoveredRoleMismatch,
      partnerPresenceSameDevice: localPartnerPresSameDev
    })) {
      nextLocal.locations = { ...(curLocal.locations || {}), [partnerRole]: null };
      localChanged = true;
    }
    if (shouldClearPoisonedPartnerEntry(curLocal?.deviceStatus?.[partnerRole], {
      myRole: effectiveMyRole,
      myDeviceId,
      myUid: effectiveMyUid,
      recoveredRoleMismatch,
      partnerPresenceSameDevice: localPartnerPresSameDev
    })) {
      nextLocal.deviceStatus = { ...(curLocal.deviceStatus || {}), [partnerRole]: null };
      localChanged = true;
    }
    if (localChanged) {
      writeLocal(LOCAL_KEYS.couple, nextLocal);
      cleanedAny = true;
    }
  }

  const db = getDb();
  if (!db || coupleAccess.status !== 'ready' || !getNavigatorOnline()) {
    return cleanedAny;
  }

  const paths = [COUPLE_SIGNAL_DOC_PATH, COUPLE_DOC_PATH];
  for (const pathParts of paths) {
    try {
      const ref = doc(db, ...pathParts);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      const data = snap.data() || {};
      const partnerPres = data?.presence?.[partnerRole];
      const partnerPresenceSameDevice = Boolean(myDeviceId && partnerPres?.deviceId === myDeviceId);
      const updates = {};

      if (isPoisonedPartnerEntry(partnerPres, {
        myRole: effectiveMyRole,
        myDeviceId,
        myUid: effectiveMyUid
      })) {
        updates[`presence.${partnerRole}`] = deleteField();
      }
      if (shouldClearPoisonedPartnerEntry(data?.locations?.[partnerRole], {
        myRole: effectiveMyRole,
        myDeviceId,
        myUid: effectiveMyUid,
        recoveredRoleMismatch,
        partnerPresenceSameDevice
      })) {
        updates[`locations.${partnerRole}`] = deleteField();
      }
      if (shouldClearPoisonedPartnerEntry(data?.deviceStatus?.[partnerRole], {
        myRole: effectiveMyRole,
        myDeviceId,
        myUid: effectiveMyUid,
        recoveredRoleMismatch,
        partnerPresenceSameDevice
      })) {
        updates[`deviceStatus.${partnerRole}`] = deleteField();
      }
      if (Object.keys(updates).length > 0) {
        await updateDoc(ref, updates);
        cleanedAny = true;
      }
    } catch {
      // Best-effort cleanup; ignore transient network/permission error
    }
  }

  return cleanedAny;
}

export async function updatePartnerActivity(who, { kind = 'active', label = 'is active', destination } = {}) {
  const id = `${who}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const target = normalizeNotificationTarget(destination);
  const activity = {
    id,
    who,
    kind,
    label,
    destination: target ? { ...target, activityId: id } : null,
    at: Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, { ...cur, lastActivity: activity });
    return activity;
  }
  if (coupleAccess.status !== 'ready' || !getNavigatorOnline()) return;
  const patch = { lastActivity: activity };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return activity;
}

export async function updatePartnerTyping(who, active, target = 'message') {
  const payload = {
    active: Boolean(active),
    target: active ? target : '',
    at: Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      typing: { ...(cur.typing || {}), [who]: payload }
    });
    return;
  }
  if (coupleAccess.status !== 'ready' || !getNavigatorOnline()) return;
  const patch = { typing: { [who]: payload } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
}

export async function updatePartnerProfile(who, patch) {
  const db = getDb();
  const baseProfile = DEFAULT_COUPLE_STATE.profiles[who] || { displayName: who, username: who };
  const cleanPatch = { ...patch, updatedAt: Date.now() };
  if (cleanPatch.username !== undefined) {
    cleanPatch.username = normalizeUsername(cleanPatch.username) || baseProfile.username;
  }
  if (!db) {
    const cur = mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      profiles: {
        ...cur.profiles,
        [who]: { ...(cur.profiles?.[who] || baseProfile), ...cleanPatch }
      }
    });
    return;
  }
  await setDoc(doc(db, ...COUPLE_DOC_PATH), { profiles: { [who]: cleanPatch } }, { merge: true });
}

export async function saveDailyAnswer(rawDayKey, who, answer, prompt) {
  const clean = String(answer || '').trim();
  const question = String(prompt || '').trim();
  const dayKey = String(rawDayKey || getIstDateKey()).trim();
  if (!clean || !dayKey) return { saved: false, alreadyAnswered: false };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    const prevDay = cur.dailyAnswers?.[dayKey] || {};
    if (prevDay[who]) return { saved: false, alreadyAnswered: true, answer: prevDay[who] };
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      dailyAnswers: {
        ...cur.dailyAnswers,
        [dayKey]: { ...(question ? { question } : {}), ...prevDay, [who]: clean }
      }
    });
    return { saved: true, alreadyAnswered: false, answer: clean };
  }

  const ref = doc(db, DAILY_ANSWERS_COL, dayKey);
  return runTransaction(db, async (transaction) => {
    const current = (await transaction.get(ref)).data();
    const existing = current?.[who];
    if (existing) return { saved: false, alreadyAnswered: true, answer: existing };
    transaction.set(ref, {
      dayKey, [who]: clean, updatedAt: Date.now(),
      ...(question && !current?.question ? { question } : {})
    }, { merge: true });
    return { saved: true, alreadyAnswered: false, answer: clean };
  });
}

export async function saveDailyQuestionPrompt(dayKey, question) {
  const clean = String(question || '').trim();
  if (!clean || !dayKey) return;
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      customQuestions: { ...(cur.customQuestions || {}), [dayKey]: clean }
    });
    return;
  }
  await setDoc(
    doc(db, ...COUPLE_DOC_PATH),
    { customQuestions: { [dayKey]: clean } },
    { merge: true }
  );
}

export async function saveCustomMoods(moodList = []) {
  const clean = Array.isArray(moodList)
    ? moodList.map((m) => String(m || '').trim()).filter(Boolean).slice(0, 16)
    : [];
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, { ...cur, customMoods: clean });
    return clean;
  }
  await setDoc(doc(db, ...COUPLE_DOC_PATH), { customMoods: clean }, { merge: true });
  return clean;
}

export async function saveCustomQuickNotes(noteList = []) {
  const clean = Array.isArray(noteList)
    ? noteList
        .map((n) => ({
          label: String(n?.label || '').trim(),
          text: String(n?.text || n?.label || '').trim()
        }))
        .filter((n) => n.label)
        .slice(0, 16)
    : [];
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, { ...cur, customQuickNotes: clean });
    return clean;
  }
  await setDoc(doc(db, ...COUPLE_DOC_PATH), { customQuickNotes: clean }, { merge: true });
  return clean;
}

// Retries use the original ID and time so a late replay cannot replace a newer note.
export async function commitConnectionNote(note) {
  const db = getDb();
  const signals = doc(db, ...COUPLE_SIGNAL_DOC_PATH);
  const legacy = doc(db, ...COUPLE_DOC_PATH);
  await runTransaction(db, async tx => {
    const state = (await tx.get(signals)).data() || {};
    const newer = old => !old || note.at > old.at || (note.at === old.at && note.id > old.id);
    const patch = {};
    if (newer(state.lastPing)) patch.lastPing = note;
    if (newer(state.connectionMessages?.[note.from])) patch.connectionMessages = { [note.from]: note };
    if (Object.keys(patch).length) {
      tx.set(signals, patch, { merge: true });
      tx.set(legacy, patch, { merge: true });
    }
  });
}

export async function sendCouplePing(from, kind, notificationTarget) {
  const id = `ping-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const destination = normalizeNotificationTarget(notificationTarget);
  const ping = {
    id,
    from,
    kind,
    at: Date.now(),
    destination: destination ? { ...destination, pingId: id } : null
  };
  const patch = { lastPing: ping };
  if ((!destination || destination.target === 'connection') && (from === 'anuj' || from === 'anvesha')) {
    patch.connectionMessages = { [from]: ping };
  }
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    const connectionMessages = mergeConnectionMessages(cur, patch);
    writeLocal(LOCAL_KEYS.couple, { ...cur, ...patch, connectionMessages });
    return ping;
  }
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return ping;
}

export async function sendAiFlirtNotification({
  from,
  fromName,
  title,
  body,
  triggerReason = 'flirty_general'
}) {
  const cleanBody = String(body || '').trim();
  if (!cleanBody) return null;
  const aiPush = {
    id: `aipush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    from: from === 'anvesha' ? 'anvesha' : 'anuj',
    fromName: fromName || (from === 'anvesha' ? 'Anvesha' : 'Anuj'),
    title: String(title || `${fromName || 'Partner'} 💘`).trim().slice(0, 72),
    body: cleanBody.slice(0, 220),
    triggerReason,
    at: Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, { ...cur, lastAiPush: aiPush });
    return aiPush;
  }
  const patch = { lastAiPush: aiPush };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return aiPush;
}

function compactDailyActivityForSync(rawMap) {
  if (!rawMap || typeof rawMap !== 'object') return {};
  const entries = Object.entries(rawMap)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object')
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 140);
  const out = {};
  for (const [k, v] of entries) {
    out[k] = {
      minutes: Math.max(0, Number(v.minutes) || 0),
      sessions: Math.max(0, Number(v.sessions) || 0),
      quizzes: Math.max(0, Number(v.quizzes) || 0),
      tasks: Math.max(0, Number(v.tasks) || 0)
    };
  }
  return out;
}

export async function savePartnerStudySubjects(who, subjects = []) {
  const role = who === 'anvesha' ? 'anvesha' : 'anuj';
  const cleanSubjects = Array.isArray(subjects)
    ? [...new Set(subjects.map((s) => String(s || '').trim().slice(0, 36)).filter(Boolean))].slice(0, 20)
    : [];
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    const existingRole = cur?.studyProgress?.[role] || {};
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      studyProgress: {
        ...(cur.studyProgress || {}),
        [role]: { ...existingRole, subjects: cleanSubjects, subjectsUpdatedAt: Date.now(), updatedAt: Date.now() }
      }
    });
    return cleanSubjects;
  }
  const patch = {
    studyProgress: {
      [role]: {
        subjects: cleanSubjects,
        subjectsUpdatedAt: Date.now(),
        updatedAt: Date.now()
      }
    }
  };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return cleanSubjects;
}

export async function savePartnerStudyProgress(who, summary = {}) {
  const role = who === 'anvesha' ? 'anvesha' : 'anuj';
  const entry = {
    todayMinutes: Math.max(0, Number(summary.todayMinutes) || 0),
    totalMinutes: Math.max(0, Number(summary.totalMinutes) || 0),
    streakDays: Math.max(0, Number(summary.streakDays) || 0),
    bestStreakDays: Math.max(0, Number(summary.bestStreakDays) || 0),
    activeDays: Math.max(0, Number(summary.activeDays) || 0),
    completedTasks: Math.max(0, Number(summary.completedTasks) || 0),
    totalTasks: Math.max(0, Number(summary.totalTasks) || 0),
    quizzesTaken: Math.max(0, Number(summary.quizzesTaken) || 0),
    avgQuizPct: Math.max(0, Number(summary.avgQuizPct) || 0),
    activeSubject: String(summary.activeSubject || '').slice(0, 60),
    studyingNow: Boolean(summary.studyingNow),
    updatedAt: Date.now()
  };
  if (Array.isArray(summary.subjects)) {
    entry.subjects = [...new Set(summary.subjects.map((s) => String(s || '').trim().slice(0, 36)).filter(Boolean))].slice(0, 20);
  }
  if (Array.isArray(summary.recentQuizzes)) {
    entry.recentQuizzes = summary.recentQuizzes.slice(0, 10).map((q) => ({
      id: String(q.id || ''),
      subject: String(q.subject || q.topic || 'General').slice(0, 40),
      topic: String(q.topic || q.subject || 'General').slice(0, 60),
      difficulty: String(q.difficulty || 'medium'),
      score: Math.max(0, Number(q.score) || 0),
      total: Math.max(1, Number(q.total) || 5),
      pct: Math.max(0, Number(q.pct) || 0),
      dateKey: String(q.dateKey || ''),
      at: Number(q.at) || Date.now()
    }));
  }
  if (summary.dailyActivity && typeof summary.dailyActivity === 'object') {
    entry.dailyActivity = compactDailyActivityForSync(summary.dailyActivity);
  }
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    const existingRole = cur?.studyProgress?.[role] || {};
    writeLocal(LOCAL_KEYS.couple, {
      ...cur,
      studyProgress: { ...(cur.studyProgress || {}), [role]: { ...existingRole, ...entry } }
    });
    return entry;
  }
  const patch = { studyProgress: { [role]: entry } };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return entry;
}

export async function createStudyChallenge({
  from,
  fromName,
  to,
  subject,
  title,
  difficulty = 'medium',
  questions = []
}) {
  const cleanQs = (Array.isArray(questions) ? questions : [])
    .map((q, idx) => ({
      id: q.id || `cq-${Date.now()}-${idx}`,
      question: String(q.question || '').trim().slice(0, 260),
      options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => String(o || '').trim().slice(0, 120)),
      correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
      explanation: String(q.explanation || '').trim().slice(0, 200)
    }))
    .filter((q) => q.question && q.options.length >= 2);
  if (cleanQs.length === 0) return null;

  const challenge = {
    id: `schal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    from: from === 'anvesha' ? 'anvesha' : 'anuj',
    fromName: fromName || (from === 'anvesha' ? 'Anvesha' : 'Anuj'),
    to: to || (from === 'anvesha' ? 'anuj' : 'anvesha'),
    subject: String(subject || 'General').trim().slice(0, 40),
    title: String(title || `${subject || 'Study'} Test`).trim().slice(0, 80),
    difficulty: ['easy', 'medium', 'hard'].includes(String(difficulty).toLowerCase())
      ? String(difficulty).toLowerCase()
      : 'medium',
    questions: cleanQs.slice(0, 12),
    attempts: {},
    createdAt: Date.now()
  };

  const curLocal = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const existing = Array.isArray(curLocal.studyChallenges) ? curLocal.studyChallenges : [];
  const nextList = [challenge, ...existing].slice(0, 24);
  writeLocal(LOCAL_KEYS.couple, { ...curLocal, studyChallenges: nextList });

  const db = getDb();
  if (!db) return challenge;

  try {
    const snap = await getDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH));
    const remoteList = snap.exists() && Array.isArray(snap.data()?.studyChallenges)
      ? snap.data().studyChallenges
      : [];
    const mergedList = mergeStudyChallenges([challenge], remoteList);
    const patch = { studyChallenges: mergedList };
    await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
    mirrorSignalToLegacy(db, patch);
  } catch {
    const patch = { studyChallenges: nextList };
    await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true }).catch(() => {});
  }
  return challenge;
}

export async function submitStudyChallengeResult(challengeId, who, { score = 0, total = 1, pct = 0, dateKey = '' } = {}) {
  const role = who === 'anvesha' ? 'anvesha' : 'anuj';
  const attempt = {
    score: Math.max(0, Number(score) || 0),
    total: Math.max(1, Number(total) || 1),
    pct: Math.max(0, Number(pct) || 0),
    dateKey: String(dateKey || ''),
    completedAt: Date.now()
  };

  const updateList = (list = []) =>
    (Array.isArray(list) ? list : []).map((c) =>
      c?.id === challengeId ? { ...c, attempts: { ...(c.attempts || {}), [role]: attempt } } : c
    );

  const curLocal = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const nextLocal = updateList(curLocal.studyChallenges);
  writeLocal(LOCAL_KEYS.couple, { ...curLocal, studyChallenges: nextLocal });

  const db = getDb();
  if (!db) return attempt;

  try {
    const snap = await getDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH));
    const remoteList = snap.exists() && Array.isArray(snap.data()?.studyChallenges)
      ? snap.data().studyChallenges
      : nextLocal;
    const mergedList = updateList(mergeStudyChallenges(nextLocal, remoteList));
    const patch = { studyChallenges: mergedList };
    await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
    mirrorSignalToLegacy(db, patch);
  } catch {
    // Local already saved
  }
  return attempt;
}

export async function deleteStudyChallenge(challengeId) {
  const deletedAt = Date.now();
  const markDeleted = (list = []) =>
    (Array.isArray(list) ? list : []).map((c) =>
      c?.id === challengeId ? { ...c, deletedAt } : c
    );
  const curLocal = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const nextLocal = markDeleted(curLocal.studyChallenges);
  writeLocal(LOCAL_KEYS.couple, { ...curLocal, studyChallenges: nextLocal });

  const db = getDb();
  if (!db) return;
  try {
    const snap = await getDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH));
    const remoteList = snap.exists() && Array.isArray(snap.data()?.studyChallenges)
      ? snap.data().studyChallenges
      : [];
    const mergedList = markDeleted(mergeStudyChallenges(nextLocal, remoteList));
    const patch = { studyChallenges: mergedList };
    await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
    mirrorSignalToLegacy(db, patch);
  } catch {
    // Ignore transient offline error
  }
}

export async function sendCoupleAlarm({ from, fromName, message, mode = 'both' }) {
  const alarm = {
    id: `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    from,
    fromName: fromName || (from === 'anuj' ? 'Anuj' : 'Anvesha'),
    message: (message || '').trim() || 'Look at your phone!',
    mode: ['both', 'vibrate', 'ring'].includes(mode) ? mode : 'both',
    at: Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
    writeLocal(LOCAL_KEYS.couple, { ...cur, activeAlarm: alarm });
    return alarm;
  }
  const patch = { activeAlarm: alarm };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return alarm;
}

export async function clearCoupleAlarm() {
  const db = getDb();
  if (!db) {
    const cur = mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
    writeLocal(LOCAL_KEYS.couple, { ...cur, activeAlarm: null });
    return;
  }
  const now = Date.now();
  await setDoc(
    doc(db, ...COUPLE_SIGNAL_DOC_PATH),
    { activeAlarm: null, activeAlarmClearedAt: now },
    { merge: true }
  );
  mirrorSignalToLegacy(db, { activeAlarm: null, activeAlarmClearedAt: now });
}

export async function updateSharedWallpaper(wallpaper) {
  const payload = {
    id: wallpaper.id || 'custom',
    customUrl: wallpaper.customUrl || null,
    updatedBy: wallpaper.updatedBy || 'anuj',
    updatedAt: Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    writeLocal(LOCAL_KEYS.couple, { ...cur, wallpaper: payload });
    return payload;
  }
  await setDoc(doc(db, ...COUPLE_DOC_PATH), { wallpaper: payload }, { merge: true });
  return payload;
}

export async function saveSongOfTheDay(who = 'anuj', { url, title = '', videoId = '' } = {}) {
  const cleanUrl = String(url || '').trim();
  const cleanVideoId = String(videoId || '').trim();
  if ((!cleanUrl && !cleanVideoId) || (who !== 'anuj' && who !== 'anvesha')) return null;
  const entry = {
    url: cleanUrl,
    videoId: cleanVideoId,
    title: String(title || '').trim(),
    addedBy: who,
    updatedAt: Date.now()
  };
  const db = getDb();
  if (!db) {
    const current = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
    const songsByPartner = { ...mergePartnerSongs(current), [who]: entry };
    writeLocal(LOCAL_KEYS.couple, { ...current, songsByPartner, songOfTheDay: entry });
    return entry;
  }

  const signalRef = doc(db, ...COUPLE_SIGNAL_DOC_PATH);
  const legacyRef = doc(db, ...COUPLE_DOC_PATH);
  await runTransaction(db, async (transaction) => {
    const [signals, legacy] = await Promise.all([
      transaction.get(signalRef),
      transaction.get(legacyRef)
    ]);
    // Preserve both slots before replacing the singleton for older builds.
    const songsByPartner = { ...mergePartnerSongs(legacy.data() || {}, signals.data() || {}), [who]: entry };
    transaction.set(signalRef, { songsByPartner, songOfTheDay: entry }, { merge: true });
    transaction.set(legacyRef, { songOfTheDay: entry }, { merge: true });
  });
  return entry;
}

export async function saveSecretWhisper(from, text, existingHistory = [], options = {}) {
  const clean = String(text || '').trim();
  const attachmentUrls = Array.isArray(options?.attachmentUrls) ? options.attachmentUrls.filter(Boolean) : [];
  if (!clean && attachmentUrls.length === 0) return null;
  const now = Date.now();
  const whisper = {
    id: options?.id || `w-${now}-${Math.random().toString(36).slice(2, 5)}`,
    from,
    text: clean || (attachmentUrls.length > 0 ? '📷 Photo' : ''),
    at: now,
    createdAt: now,
    attachmentUrls,
    messageType: attachmentUrls.length > 0 ? 'image' : 'text',
    replyToMessageId: options?.replyToMessageId || null,
    replyPreview: options?.replyPreview ? String(options.replyPreview).slice(0, 120) : null
  };
  const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const rawRetention = options?.retentionDays ?? cur?.chatRetention?.days;
  const retentionDays = rawRetention === 0 ? 0 : Math.max(1, Number(rawRetention || 1));
  const cutoffMs = retentionDays === 0 ? 0 : now - retentionDays * 24 * 60 * 60 * 1000;
  const maxStored = retentionDays === 1 ? 150 : 300;
  const merged = mergeWhisperHistory(
    { ...cur, whisperHistory: [...(Array.isArray(existingHistory) ? existingHistory : []), ...(Array.isArray(cur?.whisperHistory) ? cur.whisperHistory : [])] },
    { secretWhisper: whisper, whisperHistory: [whisper] }
  );
  const withinWindow = cutoffMs > 0 ? merged.filter((w) => getEntryTs(w) >= cutoffMs) : merged;
  const whisperHistory = (withinWindow.length > 0 ? withinWindow : merged.slice(-5)).slice(-maxStored);
  const patch = { secretWhisper: whisper, whisperHistory };
  writeLocal(LOCAL_KEYS.couple, { ...cur, ...patch });

  const db = getDb();
  if (!db) {
    return whisper;
  }
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return whisper;
}

export async function updateChatRetentionDays(days, who = 'anuj') {
  const parsed = Number(days);
  const cleanDays = [0, 1, 7, 30, 90].includes(parsed) ? parsed : 7;
  const now = Date.now();
  const chatRetention = { days: cleanDays, updatedBy: who, updatedAt: now };
  const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  writeLocal(LOCAL_KEYS.couple, { ...cur, chatRetention });

  const db = getDb();
  if (!db) return chatRetention;
  const patch = { chatRetention };
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return chatRetention;
}

export async function saveWhisperReaction(messageId, emoji, who = 'anuj') {
  if (!messageId || !who) return null;
  const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const prevMsgReacts = cur?.whisperReactions?.[messageId] || {};
  const nextVal = prevMsgReacts[who] === emoji ? '' : (emoji || '');
  const nextMsgReacts = { ...prevMsgReacts, [who]: nextVal };
  const patch = { whisperReactions: { [messageId]: { [who]: nextVal } } };
  writeLocal(LOCAL_KEYS.couple, {
    ...cur,
    whisperReactions: { ...(cur.whisperReactions || {}), [messageId]: nextMsgReacts }
  });

  const db = getDb();
  if (!db) return nextMsgReacts;
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return nextMsgReacts;
}

export async function clearWhisperChat(who = 'anuj') {
  const now = Date.now();
  const cur = readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE);
  const patch = {
    whisperClearedAt: now,
    whisperHistory: [],
    secretWhisper: { id: 'w-default', from: who, text: '', at: now, createdAt: now }
  };
  writeLocal(LOCAL_KEYS.couple, { ...cur, ...patch });

  const db = getDb();
  if (!db) return now;
  await setDoc(doc(db, ...COUPLE_SIGNAL_DOC_PATH), patch, { merge: true });
  mirrorSignalToLegacy(db, patch);
  return now;
}

// ---------- Date Bucket List ----------
const DEFAULT_BUCKET_LIST = [
  { id: 'b-1', title: 'Late night chai & long drive together', addedBy: 'anuj', done: false, createdAt: 1 },
  { id: 'b-2', title: 'Watch a sunset without checking our phones', addedBy: 'anuj', done: false, createdAt: 2 },
  { id: 'b-3', title: 'Take 100 cute photos in matching outfits', addedBy: 'anvesha', done: false, createdAt: 3 }
];

function resolveSeededCollection(items, defaults, kind) {
  const deleted = readDeletedSeeds();
  const deletedMap = deleted[kind] || {};
  if (items.length > 0) {
    markCollectionTouchedLocal(kind);
    return items.filter((item) => !deletedMap[item.id]);
  }
  if (deleted[`${kind}Touched`]) {
    return [];
  }
  return defaults.filter((item) => !deletedMap[item.id]);
}

export function getCachedBucketList() {
  const cached = readLocal(LOCAL_KEYS.bucket, null);
  if (Array.isArray(cached)) {
    const deleted = readDeletedSeeds();
    return cached.filter((item) => !deleted.bucket[item.id]);
  }
  return resolveSeededCollection([], DEFAULT_BUCKET_LIST, 'bucket');
}

export function subscribeBucketList(cb) {
  const db = getDb();
  if (!db) {
    return subscribeLocal(LOCAL_KEYS.bucket, resolveSeededCollection([], DEFAULT_BUCKET_LIST, 'bucket'), (items) => {
      cb(resolveSeededCollection(Array.isArray(items) ? items : [], DEFAULT_BUCKET_LIST, 'bucket'));
    });
  }

  let lastRawItems = [];
  const emit = () => {
    const resolved = resolveSeededCollection(lastRawItems, DEFAULT_BUCKET_LIST, 'bucket');
    saveLocalQuiet(LOCAL_KEYS.bucket, resolved);
    cb(resolved);
  };
  seedRefreshListeners.bucket.add(emit);

  const q = query(collection(db, BUCKET_COL), orderBy('createdAt', 'desc'), limit(120));
  const unsub = onCoupleSnapshot(
    q,
    (snap) => {
      lastRawItems = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
      emit();
    },
    () => cb(getCachedBucketList())
  );
  return () => {
    seedRefreshListeners.bucket.delete(emit);
    unsub?.();
  };
}

export async function fetchMoreBucketItems({ beforeCreatedAt, pageSize = 80 } = {}) {
  const db = getDb();
  if (!db || !beforeCreatedAt) return [];
  const q = query(
    collection(db, BUCKET_COL),
    orderBy('createdAt', 'desc'),
    startAfter(beforeCreatedAt),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
}

export async function addBucketItem(title, addedBy, extras = {}) {
  const item = {
    id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: title.trim(),
    addedBy,
    done: false,
    category: extras.category || 'dream',
    targetDate: extras.targetDate || '',
    createdAt: Date.now()
  };
  markCollectionTouchedLocal('bucket');
  const db = getDb();
  if (!db) {
    const cur = getCachedBucketList();
    writeLocal(LOCAL_KEYS.bucket, [...cur, item]);
    return item;
  }
  await setDoc(doc(db, BUCKET_COL, item.id), item);
  return item;
}

export async function updateBucketItem(id, patch) {
  const cleanPatch = {};
  if (typeof patch?.title === 'string') cleanPatch.title = patch.title.trim();
  if (typeof patch?.category === 'string') cleanPatch.category = patch.category;
  if (typeof patch?.targetDate === 'string') cleanPatch.targetDate = patch.targetDate;
  if (typeof patch?.done === 'boolean') cleanPatch.done = patch.done;
  if (Object.keys(cleanPatch).length === 0) return;
  cleanPatch.updatedAt = Date.now();

  const db = getDb();
  if (!db) {
    const cur = getCachedBucketList().map((x) =>
      x.id === id ? { ...x, ...cleanPatch } : x
    );
    writeLocal(LOCAL_KEYS.bucket, cur);
    return;
  }
  const seed = DEFAULT_BUCKET_LIST.find((x) => x.id === id);
  const payload = seed ? { ...seed, ...cleanPatch } : cleanPatch;
  await setDoc(doc(db, BUCKET_COL, id), payload, { merge: true });
}

export async function toggleBucketItem(id, done) {
  const db = getDb();
  if (!db) {
    const cur = getCachedBucketList().map((x) =>
      x.id === id ? { ...x, done } : x
    );
    writeLocal(LOCAL_KEYS.bucket, cur);
    return;
  }
  const seed = DEFAULT_BUCKET_LIST.find((x) => x.id === id);
  const payload = seed ? { ...seed, done, updatedAt: Date.now() } : { done, updatedAt: Date.now() };
  await setDoc(doc(db, BUCKET_COL, id), payload, { merge: true });
}

export async function deleteBucketItem(id) {
  markDeletedSeedLocal('bucket', id);
  const curFiltered = getCachedBucketList().filter((x) => x.id !== id);
  saveLocalQuiet(LOCAL_KEYS.bucket, curFiltered);

  const db = getDb();
  if (!db) {
    writeLocal(LOCAL_KEYS.bucket, curFiltered);
    return;
  }
  await Promise.allSettled([
    deleteDoc(doc(db, BUCKET_COL, id)),
    setDoc(
      doc(db, ...COUPLE_DOC_PATH),
      { deletedSeedIds: { bucket: { [id]: true }, bucketTouched: true } },
      { merge: true }
    )
  ]);
}

// ---------- Love Notes ----------
const DEFAULT_LOVE_NOTES = [
  {
    id: 'n-1',
    author: 'anuj',
    body: '18 Nov 2026 will always be my favorite day. Thank you for being mine, Gunnu ji.',
    createdAt: Date.parse('2026-11-18T12:00:00+05:30')
  }
];

export function getCachedLoveNotes() {
  const cached = readLocal(LOCAL_KEYS.notes, null);
  if (Array.isArray(cached)) {
    const deleted = readDeletedSeeds();
    return cached.filter((item) => !deleted.notes[item.id]);
  }
  return resolveSeededCollection([], DEFAULT_LOVE_NOTES, 'notes');
}

export function subscribeLoveNotes(cb) {
  const db = getDb();
  if (!db) {
    return subscribeLocal(LOCAL_KEYS.notes, resolveSeededCollection([], DEFAULT_LOVE_NOTES, 'notes'), (items) => {
      cb(resolveSeededCollection(Array.isArray(items) ? items : [], DEFAULT_LOVE_NOTES, 'notes'));
    });
  }

  let lastRawItems = [];
  const emit = () => {
    const resolved = resolveSeededCollection(lastRawItems, DEFAULT_LOVE_NOTES, 'notes');
    saveLocalQuiet(LOCAL_KEYS.notes, resolved);
    cb(resolved);
  };
  seedRefreshListeners.notes.add(emit);

  const q = query(collection(db, NOTES_COL), orderBy('createdAt', 'desc'), limit(120));
  const unsub = onCoupleSnapshot(
    q,
    (snap) => {
      lastRawItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    () => cb(getCachedLoveNotes())
  );
  return () => {
    seedRefreshListeners.notes.delete(emit);
    unsub?.();
  };
}

export async function fetchMoreLoveNotes({ beforeCreatedAt, pageSize = 80 } = {}) {
  const db = getDb();
  if (!db || !beforeCreatedAt) return [];
  const q = query(
    collection(db, NOTES_COL),
    orderBy('createdAt', 'desc'),
    startAfter(beforeCreatedAt),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addLoveNote(body, author, extras = {}) {
  const note = {
    id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    author,
    title: typeof extras.title === 'string' ? extras.title.trim() : '',
    body: body.trim(),
    createdAt: Date.now()
  };
  markCollectionTouchedLocal('notes');
  const cur = getCachedLoveNotes();
  const db = getDb();
  if (!db) {
    writeLocal(LOCAL_KEYS.notes, [note, ...cur]);
    return note;
  }
  saveLocalQuiet(LOCAL_KEYS.notes, [note, ...cur]);
  await setDoc(doc(db, NOTES_COL, note.id), note);
  return note;
}

export async function updateLoveNote(id, body, extras = {}) {
  const cleanPatch = {
    body: body.trim(),
    updatedAt: Date.now()
  };
  if (typeof extras.title === 'string') {
    cleanPatch.title = extras.title.trim();
  }
  const db = getDb();
  if (!db) {
    const cur = getCachedLoveNotes().map((x) =>
      x.id === id ? { ...x, ...cleanPatch } : x
    );
    writeLocal(LOCAL_KEYS.notes, cur);
    return;
  }
  const seed = DEFAULT_LOVE_NOTES.find((x) => x.id === id);
  const payload = seed ? { ...seed, ...cleanPatch } : cleanPatch;
  await setDoc(doc(db, NOTES_COL, id), payload, { merge: true });
}

export async function deleteLoveNote(id) {
  markDeletedSeedLocal('notes', id);
  const curFiltered = getCachedLoveNotes().filter((x) => x.id !== id);
  saveLocalQuiet(LOCAL_KEYS.notes, curFiltered);

  const db = getDb();
  if (!db) {
    writeLocal(LOCAL_KEYS.notes, curFiltered);
    return;
  }
  await Promise.allSettled([
    deleteDoc(doc(db, NOTES_COL, id)),
    setDoc(
      doc(db, ...COUPLE_DOC_PATH),
      { deletedSeedIds: { notes: { [id]: true }, notesTouched: true } },
      { merge: true }
    )
  ]);
}

// ---------- Custom Special Occasions ----------
export function getCachedSpecialDates() {
  return readLocal(LOCAL_KEYS.occasions, []);
}

export function subscribeSpecialDates(cb, { limitCount = 100 } = {}) {
  const db = getDb();
  if (!db) return subscribeLocal(LOCAL_KEYS.occasions, [], cb);

  const q = query(collection(db, OCCASIONS_COL), orderBy('createdAt', 'desc'), limit(limitCount));
  return onCoupleSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
      saveLocalQuiet(LOCAL_KEYS.occasions, items);
      cb(items);
    },
    () => cb(readLocal(LOCAL_KEYS.occasions, []))
  );
}

// ---------- Real-Time One-Time Secret Code Pairing ----------
const SECRET_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function normalizeSecretCode(raw = '') {
  return String(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function generateSecretCode(length = 6) {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographic RNG unavailable');
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += SECRET_CODE_CHARS[bytes[i] % SECRET_CODE_CHARS.length];
  }
  return out;
}

const PAIRING_CODE_TTL_MS = 15 * 60 * 1000;
let pairingAttemptState = { count: 0, lockedUntil: 0 };

export async function createSecretPairingCode({ hostId = 'anuj', deviceId = '', bootstrapSecret = '' } = {}) {
  const now = Date.now();
  const db = getDb();
  const pairUrl = resolvePairApiUrl();

  if (db) {
    if (!pairUrl) {
      throw new Error('Server pairing endpoint (VITE_PAIR_API_URL) not configured');
    }
    const token = await getFirebaseIdToken();
    if (!token) {
      throw new Error('Firebase authentication required to create a pairing code');
    }
    const res = await fetchAppApi(pairUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ action: 'create-code', hostId, deviceId, bootstrapSecret })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.pairing) {
      throw new Error(json?.error || `Pairing service error (${res.status})`);
    }
    verifyCoupleAccess({ force: true }).catch(() => {});
    return json.pairing;
  }

  const pairing = {
    code: generateSecretCode(6),
    hostId,
    hostDeviceId: deviceId || null,
    createdAt: now,
    expiresAt: now + PAIRING_CODE_TTL_MS,
    pairedAt: null,
    partnerId: null,
    partnerDeviceId: null,
    used: false
  };
  const cur = mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
  writeLocal(LOCAL_KEYS.couple, { ...cur, pairing });
  return pairing;
}

export async function joinBySecretCode({ code, deviceId = '', preferredId = null } = {}) {
  const cleanCode = normalizeSecretCode(code);
  if (!cleanCode || cleanCode.length < 4) {
    return { ok: false, error: 'Enter the secret code shared by your partner.' };
  }

  if (pairingAttemptState.lockedUntil > Date.now()) {
    const secs = Math.ceil((pairingAttemptState.lockedUntil - Date.now()) / 1000);
    return { ok: false, error: `Too many pairing attempts. Try again in ${secs}s.` };
  }

  const db = getDb();
  if (db) {
    const pairUrl = resolvePairApiUrl();
    if (!pairUrl) {
      return { ok: false, error: 'Server pairing endpoint (VITE_PAIR_API_URL) unavailable.' };
    }
    const token = await getFirebaseIdToken();
    if (!token) {
      return { ok: false, error: 'Firebase session unavailable — reconnect and try again.' };
    }
    const res = await fetchAppApi(pairUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ action: 'redeem-code', code: cleanCode, deviceId, preferredId })
    }).catch(() => null);
    const json = await res?.json?.().catch(() => ({}));
    if (!res || !res.ok || !json?.ok) {
      pairingAttemptState.count += 1;
      if (pairingAttemptState.count >= 5) {
        pairingAttemptState = { count: 0, lockedUntil: Date.now() + 60_000 };
      }
      return { ok: false, error: json?.error || 'Could not verify pairing code with server.' };
    }
    pairingAttemptState = { count: 0, lockedUntil: 0 };
    verifyCoupleAccess({ force: true }).catch(() => {});
    return {
      ok: true,
      assignedId: json.assignedId,
      pairing: { code: cleanCode, pairedAt: json.pairedAt || Date.now(), used: true }
    };
  }

  const state = mergeCoupleState(readLocal(LOCAL_KEYS.couple, DEFAULT_COUPLE_STATE));
  const activePairing = state?.pairing;
  const activeCode = normalizeSecretCode(activePairing?.code || '');
  if (!activeCode) {
    return { ok: false, error: 'No active secret code found yet. Ask your partner to create one first.' };
  }
  if (activePairing?.expiresAt && Date.now() > activePairing.expiresAt) {
    return { ok: false, error: 'Secret code expired (15m limit). Ask your partner to generate a fresh code.' };
  }
  if (activePairing?.used && activePairing?.partnerDeviceId && activePairing.partnerDeviceId !== deviceId) {
    return { ok: false, error: 'This one-time secret code has already been redeemed.' };
  }
  if (cleanCode !== activeCode) {
    pairingAttemptState.count += 1;
    if (pairingAttemptState.count >= 5) {
      pairingAttemptState = { count: 0, lockedUntil: Date.now() + 60_000 };
    }
    return { ok: false, error: 'Secret code does not match. Double-check with your partner.' };
  }

  pairingAttemptState = { count: 0, lockedUntil: 0 };
  const hostId = activePairing?.hostId === 'anvesha' ? 'anvesha' : 'anuj';
  const assignedId = preferredId || (hostId === 'anuj' ? 'anvesha' : 'anuj');
  const nextPairing = {
    ...activePairing,
    pairedAt: Date.now(),
    partnerId: assignedId,
    partnerDeviceId: deviceId || null,
    used: true
  };
  writeLocal(LOCAL_KEYS.couple, { ...state, pairing: nextPairing });
  return { ok: true, assignedId, pairing: nextPairing };
}

export async function addSpecialDate({ title, month, day, emoji = '💝', id, createdAt }) {
  const item = {
    id: id || `occ-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: title.trim(),
    month: Number(month),
    day: Number(day),
    emoji,
    createdAt: createdAt || Date.now()
  };
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.occasions, []);
    writeLocal(LOCAL_KEYS.occasions, [...cur, item]);
    return item;
  }
  await setDoc(doc(db, OCCASIONS_COL, item.id), item);
  return item;
}

export async function deleteSpecialDate(id) {
  const db = getDb();
  if (!db) {
    const cur = readLocal(LOCAL_KEYS.occasions, []).filter((x) => x.id !== id);
    writeLocal(LOCAL_KEYS.occasions, cur);
    return;
  }
  await deleteDoc(doc(db, OCCASIONS_COL, id));
}

// ---------- App Release & In-App Update Metadata ----------
export function subscribeAppRelease(cb) {
  const db = getDb();
  if (!db) return () => {};
  return onSnapshot(
    doc(db, ...APP_RELEASE_DOC_PATH),
    (snap) => {
      cb(snap.exists() ? snap.data() : null);
    },
    () => {}
  );
}

export async function fetchAppReleaseDoc() {
  const db = getDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, ...APP_RELEASE_DOC_PATH));
    return snap.exists() ? snap.data() : null;
  } catch {
    return null;
  }
}

export async function publishAppReleaseDoc({ version, build, notes = '', playUrl = '' }) {
  const db = getDb();
  if (!db) return null;
  const payload = {
    version: String(version || '').replace(/^v/i, ''),
    build: Number(build) || 1,
    notes: String(notes || '').trim(),
    playUrl: playUrl || 'https://play.google.com/store/apps/details?id=agunnu.vercel.app',
    publishedAt: Date.now()
  };
  await setDoc(doc(db, ...APP_RELEASE_DOC_PATH), payload, { merge: true });
  return payload;
}
