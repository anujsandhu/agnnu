const DB_NAME = 'agnnu_identity_vault_v1';
const STORE_NAME = 'vault';
const COOKIE_NAME = 'agnnu_id_vault_v1';

const KEYS = {
  me: 'anvesha_active_partner_v1',
  pairedOnce: 'anvesha_paired_once_v1',
  pairingCode: 'anvesha_paired_code_v1',
  deviceId: 'anvesha_device_id_v1',
  pinHash: 'anvesha_app_lock_hash_v1'
};

function openVaultDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key) {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key, value) {
  const db = await openVaultDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
  } catch {
    // Ignore IDB quota / private mode
  }
}

function readCookieSnapshot() {
  if (typeof document === 'undefined' || !document.cookie) return null;
  try {
    const entry = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${COOKIE_NAME}=`));
    if (!entry) return null;
    const raw = decodeURIComponent(entry.split('=').slice(1).join('='));
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCookieSnapshot(payload) {
  if (typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(JSON.stringify(payload));
    document.cookie = `${COOKIE_NAME}=${encoded}; path=/; max-age=315360000; SameSite=Lax`;
  } catch {
    // Ignore
  }
}

/**
 * Synchronously reads identity + device binding across localStorage, legacy keys,
 * and cookie fallback so updates never force a spurious logout or unpair.
 */
export function readIdentitySync() {
  let me = null;
  let pairedOnce = false;
  let pairingCode = '';
  let deviceId = '';

  try {
    const lsMe = localStorage.getItem(KEYS.me) || localStorage.getItem('activePartner');
    if (lsMe === 'anuj' || lsMe === 'anvesha') me = lsMe;
    pairedOnce =
      localStorage.getItem(KEYS.pairedOnce) === '1' ||
      localStorage.getItem('pairedOnce') === '1' ||
      Boolean(me);
    pairingCode = localStorage.getItem(KEYS.pairingCode) || '';
    deviceId = localStorage.getItem(KEYS.deviceId) || '';
  } catch {
    // Ignore storage block
  }

  const cookie = readCookieSnapshot();
  if (cookie) {
    if (!me && (cookie.me === 'anuj' || cookie.me === 'anvesha')) me = cookie.me;
    if (!pairedOnce && cookie.pairedOnce) pairedOnce = true;
    if (!pairingCode && cookie.pairingCode) pairingCode = cookie.pairingCode;
    if (!deviceId && cookie.deviceId) deviceId = cookie.deviceId;
  }

  if (me && pairedOnce) {
    try {
      localStorage.setItem(KEYS.me, me);
      localStorage.setItem(KEYS.pairedOnce, '1');
      if (pairingCode) localStorage.setItem(KEYS.pairingCode, pairingCode);
      if (deviceId) localStorage.setItem(KEYS.deviceId, deviceId);
    } catch {
      // Ignore
    }
  }

  return { me, pairedOnce, pairingCode, deviceId };
}

/**
 * Persists identity + pairing credentials redundantly across localStorage,
 * first-party cookie, and IndexedDB so Android/PWA updates stay signed in.
 */
export function persistIdentityEverywhere({ me, pairedOnce = true, pairingCode, deviceId } = {}) {
  try {
    if (me === 'anuj' || me === 'anvesha') {
      localStorage.setItem(KEYS.me, me);
    }
    if (pairedOnce) {
      localStorage.setItem(KEYS.pairedOnce, '1');
    }
    if (pairingCode) {
      localStorage.setItem(KEYS.pairingCode, pairingCode);
    }
    if (deviceId) {
      localStorage.setItem(KEYS.deviceId, deviceId);
    }
  } catch {
    // Ignore
  }

  const existing = readCookieSnapshot() || {};
  const snapshot = {
    me: me === 'anuj' || me === 'anvesha' ? me : existing.me || null,
    pairedOnce: Boolean(pairedOnce || existing.pairedOnce || me),
    pairingCode: pairingCode || existing.pairingCode || '',
    deviceId: deviceId || existing.deviceId || '',
    savedAt: Date.now()
  };
  writeCookieSnapshot(snapshot);
  idbSet('identity', snapshot);
}

export function persistPinHashToVault(pinHash) {
  if (!pinHash) return;
  idbSet('pinHash', pinHash);
}

/**
 * Asynchronously recovers identity, deviceId, or PIN hash from IndexedDB if
 * an update wiped localStorage / cookies cleanly.
 */
export async function hydrateIdentityFromVault() {
  const [vaultId, vaultPin] = await Promise.all([
    idbGet('identity'),
    idbGet('pinHash')
  ]);

  if (vaultPin) {
    try {
      if (!localStorage.getItem(KEYS.pinHash)) {
        localStorage.setItem(KEYS.pinHash, vaultPin);
      }
    } catch {
      // Ignore
    }
  }

  if (vaultId && (vaultId.me === 'anuj' || vaultId.me === 'anvesha')) {
    persistIdentityEverywhere({
      me: vaultId.me,
      pairedOnce: vaultId.pairedOnce !== false,
      pairingCode: vaultId.pairingCode,
      deviceId: vaultId.deviceId
    });
  }

  return { identity: vaultId, pinHash: vaultPin };
}
