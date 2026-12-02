export const DEFAULT_US_TILE_ORDER = [
  'hero',
  'song',
  'whisper',
  'alarm',
  'mood',
  'question',
  'quickNotes',
  'specialDays',
  'bucket',
  'loveNotes'
];

const TILE_ORDER_STORAGE_KEY = 'anvesha_us_tile_order_v1';

/**
 * Ensures any saved tile order contains every known tile ID exactly once,
 * appending new tiles from updates while removing obsolete IDs.
 */
export function normalizeTileOrder(candidate, defaults = DEFAULT_US_TILE_ORDER) {
  const validSet = new Set(defaults);
  const seen = new Set();
  const out = [];

  if (Array.isArray(candidate)) {
    for (const id of candidate) {
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }

  for (const id of defaults) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function moveTileBy(order, tileId, delta) {
  const idx = order.indexOf(tileId);
  if (idx < 0) return order;
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= order.length) return order;
  const next = order.slice();
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function swapTiles(order, fromId, toId) {
  const fromIdx = order.indexOf(fromId);
  const toIdx = order.indexOf(toId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return order;
  const next = order.slice();
  [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
  return next;
}

export function loadTileOrder(ownerKey = 'shared') {
  try {
    const raw = localStorage.getItem(`${TILE_ORDER_STORAGE_KEY}_${ownerKey}`);
    if (!raw) return DEFAULT_US_TILE_ORDER.slice();
    return normalizeTileOrder(JSON.parse(raw));
  } catch {
    return DEFAULT_US_TILE_ORDER.slice();
  }
}

export function saveTileOrder(ownerKey = 'shared', order) {
  try {
    localStorage.setItem(
      `${TILE_ORDER_STORAGE_KEY}_${ownerKey}`,
      JSON.stringify(normalizeTileOrder(order))
    );
  } catch {
    // Ignore storage errors
  }
}

const BUCKET_ORDER_KEY = 'agnnu_bucket_order_v1';

export function loadBucketOrder(ownerKey = 'shared') {
  try {
    const raw = localStorage.getItem(`${BUCKET_ORDER_KEY}_${ownerKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBucketOrder(ownerKey = 'shared', ids = []) {
  try {
    localStorage.setItem(`${BUCKET_ORDER_KEY}_${ownerKey}`, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}
