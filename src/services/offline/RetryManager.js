const DEFAULT_BASE_MS = 1200;
const DEFAULT_MAX_MS = 120_000;
const MAX_ATTEMPTS = 8;

const PERMANENT_ERROR_CODES = new Set([
  'permission-denied',
  'invalid-argument',
  'failed-precondition',
  'unauthenticated'
]);

/**
 * Exponential backoff with randomized decorrelated jitter (0.5x to 1.0x) to prevent retry storms.
 */
export function calculateBackoffMs(attempt = 1, { baseMs = DEFAULT_BASE_MS, maxMs = DEFAULT_MAX_MS, rng = Math.random } = {}) {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt - 1)));
  const jitterFactor = 0.5 + rng() * 0.5;
  return Math.round(exp * jitterFactor);
}

export function isPermanentSyncError(error) {
  const code = String(error?.code || '').toLowerCase();
  if (PERMANENT_ERROR_CODES.has(code)) return true;
  if (error?.permanent === true) return true;
  const status = Number(error?.status || 0);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export function evaluateFailure(error, currentAttempts = 0, opts = {}) {
  const nextAttempt = currentAttempts + 1;
  const maxAttempts = opts.maxAttempts || MAX_ATTEMPTS;
  if (isPermanentSyncError(error) || nextAttempt >= maxAttempts) {
    return {
      fatal: true,
      attempts: nextAttempt,
      nextRetryAt: 0,
      errorMessage: error?.message || 'Synchronization rejected'
    };
  }
  const delayMs = calculateBackoffMs(nextAttempt, opts);
  return {
    fatal: false,
    attempts: nextAttempt,
    nextRetryAt: Date.now() + delayMs,
    delayMs,
    errorMessage: error?.message || 'Temporary network interruption'
  };
}
