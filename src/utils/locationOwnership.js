/**
 * Helpers for attributing device-owned telemetry (GPS locations, device status,
 * presence) to the device's true owner and rejecting/cleaning cross-profile leaks.
 */

export function isValidCoordinates(loc) {
  return Boolean(
    loc &&
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lng) &&
      (loc.lat !== 0 || loc.lng !== 0)
  );
}

/**
 * Attaches device/owner attribution metadata to device-physical telemetry payloads.
 */
export function buildOwnedTelemetryPayload(payload = {}, { ownerRole = null, deviceId = '', uid = null } = {}) {
  const out = { ...payload };
  if (ownerRole === 'anuj' || ownerRole === 'anvesha') {
    out.ownerRole = ownerRole;
  }
  if (deviceId) {
    out.deviceId = deviceId;
  }
  if (uid) {
    out.uid = uid;
  }
  return out;
}

/**
 * Returns true when a partner's telemetry entry was actually written by THIS
 * device or THIS user's role (e.g. after switching device profile temporarily).
 */
export function isPoisonedPartnerEntry(entry, { myRole = null, myDeviceId = '', myUid = null } = {}) {
  if (!entry || typeof entry !== 'object') return false;
  if (myDeviceId && entry.deviceId && entry.deviceId === myDeviceId) return true;
  if (myRole && entry.ownerRole && entry.ownerRole === myRole) return true;
  if (myUid && entry.uid && entry.uid === myUid) return true;
  return false;
}

/**
 * Returns true when a stored partner telemetry entry should be purged from
 * Firestore / local cache because this device previously wrote to the partner's slot.
 */
export function shouldClearPoisonedPartnerEntry(
  entry,
  {
    myRole = null,
    myDeviceId = '',
    myUid = null,
    recoveredRoleMismatch = false,
    partnerPresenceSameDevice = false
  } = {}
) {
  if (!entry || typeof entry !== 'object') return false;
  if (isPoisonedPartnerEntry(entry, { myRole, myDeviceId, myUid })) {
    return true;
  }
  // Legacy entries written before deviceId/ownerRole attribution was added have
  // no ownership tags; clear them only when we know this device switched onto
  // the partner's slot (role mismatch recovery or partner presence bound to this device).
  const isUntaggedLegacy = !entry.ownerRole && !entry.deviceId && !entry.uid;
  return isUntaggedLegacy && Boolean(recoveredRoleMismatch || partnerPresenceSameDevice);
}

/**
 * Returns the partner's location only if it has valid non-zero coordinates and
 * was not written by this device / role.
 */
export function resolveSafePartnerLocation(partnerLoc, { myRole = null, myDeviceId = '', myUid = null } = {}) {
  if (!isValidCoordinates(partnerLoc)) return null;
  if (isPoisonedPartnerEntry(partnerLoc, { myRole, myDeviceId, myUid })) {
    return null;
  }
  return partnerLoc;
}
