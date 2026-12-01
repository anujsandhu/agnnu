import { initializeApp, getApps } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  setDoc
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim()
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let cachedDb = null;

function getDb() {
  if (!isFirebaseConfigured()) return null;
  if (cachedDb) return cachedDb;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  cachedDb = getFirestore(app);
  return cachedDb;
}

const PORTRAITS_COL = 'portraits';
const LOCK_DOC_PATH = ['appSettings', 'lock'];

export async function fetchFirestorePortraits() {
  const db = getDb();
  if (!db) return [];
  const q = query(collection(db, PORTRAITS_COL), orderBy('createdAt', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveFirestorePortrait(record) {
  const db = getDb();
  if (!db) return false;
  await setDoc(doc(db, PORTRAITS_COL, record.id), {
    label: record.label,
    imageUrl: record.imageUrl,
    cloudinaryPublicId: record.cloudinaryPublicId || null,
    createdAt: record.createdAt || Date.now(),
    focal: record.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
  });
  return true;
}

export async function deleteFirestorePortrait(id) {
  const db = getDb();
  if (!db) return false;
  await deleteDoc(doc(db, PORTRAITS_COL, id));
  return true;
}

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
  await setDoc(doc(db, ...LOCK_DOC_PATH), {
    pinHash,
    updatedAt: Date.now()
  });
  return true;
}
