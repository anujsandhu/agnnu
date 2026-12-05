import { LocalDatabase } from './LocalDatabase.js';
import { COALESCIBLE_OPS, createOperationId, OP_PRIORITY, OPS, validateOperationSpec } from './OperationRegistry.js';

export const QUEUE_STATUS = Object.freeze({
  LOCAL_PENDING: 'LOCAL_PENDING',
  IN_FLIGHT: 'IN_FLIGHT',
  RETRY_WAIT: 'RETRY_WAIT',
  FAILED: 'FAILED'
});

/**
 * Persistent synchronization operation queue stored inside LocalDatabase.syncQueue.
 * Operations are never deleted until explicit server acknowledgement succeeds.
 */
class SyncQueueManager {
  async enqueue({
    type,
    entityType,
    entityId,
    payload,
    opId = createOperationId(),
    dependsOn = null,
    priority = OP_PRIORITY[type] ?? 2
  }, records = []) {
    validateOperationSpec({ type, entityType, entityId, payload });
    const now = Date.now();

    if (COALESCIBLE_OPS.has(type)) {
      const existing = await LocalDatabase.query('syncQueue', { where: { entityId } });
      const active = existing.find(
        (item) => item.type === type && item.status !== QUEUE_STATUS.IN_FLIGHT
      );
      if (active) {
        const updated = {
          ...active,
          payload,
          priority,
          status: QUEUE_STATUS.LOCAL_PENDING,
          nextRetryAt: 0,
          updatedAt: now
        };
        await LocalDatabase.put('syncQueue', updated);
        return updated;
      }
    }

    const op = {
      opId,
      type,
      entityType,
      entityId,
      payload,
      dependsOn,
      priority,
      status: QUEUE_STATUS.LOCAL_PENDING,
      attempts: 0,
      nextRetryAt: 0,
      lastError: '',
      createdAt: now,
      updatedAt: now
    };
    if (records.length) {
      await LocalDatabase.putTogether([...records, { table: 'syncQueue', record: op }]);
    } else {
      await LocalDatabase.put('syncQueue', op);
    }
    return op;
  }

  async getAll() {
    return LocalDatabase.getAll('syncQueue', { orderBy: 'createdAt' });
  }

  async getPendingSummary() {
    const rows = await this.getAll();
    let pending = 0;
    let inFlight = 0;
    let failed = 0;
    const failedTypes = new Set();
    for (const row of rows) {
      if (row.status === QUEUE_STATUS.FAILED) {
        failed += 1;
        failedTypes.add(row.type);
      }
      else if (row.status === QUEUE_STATUS.IN_FLIGHT) inFlight += 1;
      else pending += 1;
    }
    return {
      total: rows.length,
      pending,
      inFlight,
      failed,
      failedTypes: [...failedTypes],
      activeCount: pending + inFlight
    };
  }

  /**
   * Recover any IN_FLIGHT operations orphaned when the app or browser tab was killed mid-sync.
   */
  async recoverInterrupted() {
    const rows = await LocalDatabase.query('syncQueue', {
      where: { status: QUEUE_STATUS.IN_FLIGHT }
    });
    const recovered = [];
    for (const row of rows) {
      const updated = {
        ...row,
        status: QUEUE_STATUS.LOCAL_PENDING,
        updatedAt: Date.now()
      };
      await LocalDatabase.put('syncQueue', updated);
      recovered.push(updated);
    }
    return recovered.length;
  }

  async peekReadyBatch(now = Date.now(), limit = 10) {
    const all = await this.getAll();
    const byOpId = new Map(all.map((item) => [item.opId, item]));
    const ready = all.filter((op) => {
      if (op.status === QUEUE_STATUS.FAILED || op.status === QUEUE_STATUS.IN_FLIGHT) {
        return false;
      }
      if (op.status === QUEUE_STATUS.RETRY_WAIT && op.nextRetryAt > now) {
        return false;
      }
      if (op.dependsOn && byOpId.has(op.dependsOn)) {
        return false;
      }
      return true;
    });

    ready.sort((a, b) => {
      if ((a.priority ?? 2) !== (b.priority ?? 2)) {
        return (a.priority ?? 2) - (b.priority ?? 2);
      }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    return ready.slice(0, limit);
  }

  async markInFlight(opId) {
    const cur = await LocalDatabase.get('syncQueue', opId);
    if (!cur) return null;
    const next = { ...cur, status: QUEUE_STATUS.IN_FLIGHT, updatedAt: Date.now() };
    await LocalDatabase.put('syncQueue', next);
    return next;
  }

  async markRetry(opId, { attempts, nextRetryAt, errorMessage }) {
    const cur = await LocalDatabase.get('syncQueue', opId);
    if (!cur) return null;
    const next = {
      ...cur,
      status: QUEUE_STATUS.RETRY_WAIT,
      attempts,
      nextRetryAt,
      lastError: errorMessage || '',
      updatedAt: Date.now()
    };
    await LocalDatabase.put('syncQueue', next);
    return next;
  }

  async markFailed(opId, { attempts, errorMessage }) {
    const cur = await LocalDatabase.get('syncQueue', opId);
    if (!cur) return null;
    const next = {
      ...cur,
      status: QUEUE_STATUS.FAILED,
      attempts,
      lastError: errorMessage || 'Permanent sync failure',
      updatedAt: Date.now()
    };
    await LocalDatabase.put('syncQueue', next);
    return next;
  }

  /**
   * Called strictly AFTER remote server acknowledgement succeeds.
   */
  async acknowledge(opId) {
    await LocalDatabase.delete('syncQueue', opId);
  }

  async retryFailedOperations({ maxPreviousAttempts = Infinity } = {}) {
    const rows = await LocalDatabase.query('syncQueue', {
      where: { status: QUEUE_STATUS.FAILED }
    });
    let retried = 0;
    for (const row of rows) {
      if ((row.attempts || 0) >= maxPreviousAttempts) continue;
      await LocalDatabase.put('syncQueue', {
        ...row,
        status: QUEUE_STATUS.LOCAL_PENDING,
        attempts: 0,
        nextRetryAt: 0,
        lastError: '',
        updatedAt: Date.now()
      });
      retried += 1;
    }
    return retried;
  }

  async clearFailedOperations() {
    const rows = await LocalDatabase.query('syncQueue', {
      where: { status: QUEUE_STATUS.FAILED }
    });
    for (const row of rows) {
      await LocalDatabase.delete('syncQueue', row.opId);
    }
    return rows.length;
  }

  /**
   * Removes queued operations pinned to the other partner's role (e.g. left over
   * after switching profiles on one phone) so they cannot permanently stick the
   * sync indicator on "Sync issue".
   */
  async purgeIncompatibleRoleOperations(validRole) {
    if (validRole !== 'anuj' && validRole !== 'anvesha') return 0;
    const rows = await this.getAll();
    let purged = 0;
    for (const row of rows) {
      const p = row?.payload || {};
      const isWrongAutoReceipt =
        row.type === OPS.MESSAGE_RECEIPT &&
        (p.recipientId === 'anuj' || p.recipientId === 'anvesha') &&
        p.recipientId !== validRole;
      const isWrongLocationPush =
        row.type === OPS.LOCATION_UPDATE &&
        (p.who === 'anuj' || p.who === 'anvesha') &&
        p.who !== validRole;

      // Preserve user-authored content even when its original profile is unavailable.
      if (isWrongAutoReceipt || isWrongLocationPush) {
        await LocalDatabase.delete('syncQueue', row.opId);
        purged += 1;
      }
    }
    return purged;
  }
}

export const SyncQueue = new SyncQueueManager();
