import { registerPlugin } from '@capacitor/core';
import { persistPinHashToVault } from './identityPersistence.js';

const AppPermissions = registerPlugin('AppPermissions');
const isCapacitorNative = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

const PIN_HASH_KEY = 'anvesha_app_lock_hash_v1';
const BIO_CRED_KEY = 'anvesha_app_lock_bio_id_v1';
const NATIVE_BIO_KEY = 'anvesha_app_lock_bio_native_v1';
const ATTEMPTS_KEY = 'anvesha_app_lock_attempts_v1';
const LOCK_SALT = 'anvesha-gunnu-18nov2026';
const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_MS = 30_000;
export const DEFAULT_PIN = '1225';

export function getLockCooldownRemainingMs() {
  try {
    const raw = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || 'null');
    if (!raw?.lockedUntil) return 0;
    const rem = raw.lockedUntil - Date.now();
    return rem > 0 ? rem : 0;
  } catch {
    return 0;
  }
}

export function recordFailedPinAttempt() {
  try {
    const prev = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{"count":0}');
    const count = (prev.count || 0) + 1;
    const lockedUntil = count >= MAX_FAILED_ATTEMPTS ? Date.now() + COOLDOWN_MS : 0;
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ count: lockedUntil ? 0 : count, lockedUntil }));
    return lockedUntil ? COOLDOWN_MS : 0;
  } catch {
    return 0;
  }
}

export function clearFailedPinAttempts() {
  try {
    localStorage.removeItem(ATTEMPTS_KEY);
  } catch {
    // Ignore
  }
}

export function hasStoredPin() {
  try {
    return Boolean(localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

export function getStoredPinHash() {
  try {
    return localStorage.getItem(PIN_HASH_KEY);
  } catch {
    return null;
  }
}

export function setLocalPinHash(hash) {
  try {
    localStorage.setItem(PIN_HASH_KEY, hash);
  } catch {
    // Ignore storage quota issues
  }
  persistPinHashToVault(hash);
}

export async function hashPin(pin) {
  const input = `${LOCK_SALT}:${pin}`;
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if WebCrypto subtle is unavailable on insecure HTTP origin
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export async function verifyPin(pin) {
  const stored = getStoredPinHash();
  if (!stored) {
    return pin === DEFAULT_PIN;
  }
  const candidate = await hashPin(pin);
  return candidate === stored;
}

export async function isBiometricSupported() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.checkBiometricAvailable();
      return Boolean(res?.available);
    } catch {
      return false;
    }
  }
  if (!window.PublicKeyCredential || !navigator.credentials) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasBiometricEnabled() {
  try {
    if (isCapacitorNative()) {
      return localStorage.getItem(NATIVE_BIO_KEY) === '1';
    }
    return Boolean(localStorage.getItem(BIO_CRED_KEY));
  } catch {
    return false;
  }
}

function randomChallenge() {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  return buf;
}

function toBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function enableBiometricLock() {
  if (isCapacitorNative()) {
    const res = await AppPermissions.authenticateBiometric({
      title: 'Enable Fingerprint Unlock',
      subtitle: 'Verify your fingerprint or face to unlock Agnnu faster'
    });
    if (!res?.success) {
      throw new Error(res?.error || 'Fingerprint verification cancelled');
    }
    localStorage.setItem(NATIVE_BIO_KEY, '1');
    return true;
  }

  const available = await isBiometricSupported();
  if (!available) throw new Error('Fingerprint / biometric unlock is not available on this device');

  const userId = new TextEncoder().encode('anvesha-app-user');
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomChallenge(),
      rp: { name: 'Agnnu' },
      user: {
        id: userId,
        name: 'anvesha',
        displayName: 'Anvesha'
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: 60000
    }
  });

  if (!credential?.rawId) {
    throw new Error('Could not register biometric credential');
  }
  localStorage.setItem(BIO_CRED_KEY, toBase64Url(credential.rawId));
  return true;
}

export function disableBiometricLock() {
  try {
    localStorage.removeItem(BIO_CRED_KEY);
    localStorage.removeItem(NATIVE_BIO_KEY);
  } catch {
    // Ignore
  }
}

export async function unlockWithBiometric() {
  if (isCapacitorNative()) {
    if (!hasBiometricEnabled()) return false;
    const res = await AppPermissions.authenticateBiometric({
      title: 'Unlock Agnnu',
      subtitle: 'Verify your fingerprint or face to open'
    });
    return Boolean(res?.success);
  }

  const storedId = localStorage.getItem(BIO_CRED_KEY);
  if (!storedId) return false;

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: randomChallenge(),
      allowCredentials: [
        {
          id: fromBase64Url(storedId),
          type: 'public-key',
          transports: ['internal']
        }
      ],
      userVerification: 'required',
      timeout: 60000
    }
  });

  return Boolean(assertion);
}
