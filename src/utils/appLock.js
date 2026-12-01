const PIN_HASH_KEY = 'anvesha_app_lock_hash_v1';
const BIO_CRED_KEY = 'anvesha_app_lock_bio_id_v1';
const LOCK_SALT = 'anvesha-gunnu-18nov2026';
export const DEFAULT_PIN = '1225';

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
  if (!window.PublicKeyCredential || !navigator.credentials) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasBiometricEnabled() {
  try {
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
  const available = await isBiometricSupported();
  if (!available) throw new Error('Fingerprint / biometric unlock is not available on this device');

  const userId = new TextEncoder().encode('anvesha-app-user');
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomChallenge(),
      rp: { name: 'I Love You' },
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
  } catch {
    // Ignore
  }
}

export async function unlockWithBiometric() {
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
