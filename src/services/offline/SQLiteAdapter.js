import { registerPlugin } from '@capacitor/core';
import { DatabaseAdapter } from './DatabaseAdapter.js';
import { DexieAdapter } from './DexieAdapter.js';
import { TABLE_PRIMARY_KEYS } from './Schema.js';

const AgnnuSqlite = registerPlugin('AgnnuSqlite');

/**
 * Android native SQLite repository backed by AgnnuSqlitePlugin (SQLiteOpenHelper)
 * with transparent Dexie/IndexedDB fallback if native bridge is unavailable.
 */
export class SQLiteAdapter extends DatabaseAdapter {
  constructor() {
    super('sqlite');
    this.ready = false;
    this.fallback = null;
  }

  async init() {
    if (this.ready || this.fallback) return this;
    try {
      await AgnnuSqlite.initDatabase();
      this.ready = true;
    } catch {
      this.fallback = new DexieAdapter();
      await this.fallback.init();
    }
    return this;
  }

  async _withFallback(nativeCall, fallbackCall) {
    await this.init();
    // Once SQLite is open, switching stores on a write error would strand pending work.
    return this.fallback ? fallbackCall(this.fallback) : nativeCall();
  }

  async get(table, key) {
    return this._withFallback(
      async () => {
        const res = await AgnnuSqlite.getRecord({ table, key: String(key) });
        return res?.record || null;
      },
      (fb) => fb.get(table, key)
    );
  }

  async getAll(table, opts = {}) {
    return this._withFallback(
      async () => {
        const res = await AgnnuSqlite.queryRecords({ table, ...opts });
        return Array.isArray(res?.rows) ? res.rows : [];
      },
      (fb) => fb.getAll(table, opts)
    );
  }

  async put(table, record) {
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    const key = record?.[pk];
    if (key === undefined || key === null) throw new Error(`Missing key "${pk}" for ${table}`);
    return this._withFallback(
      async () => {
        await AgnnuSqlite.putRecord({
          table,
          key: String(key),
          record,
          updatedAt: Number(record.updatedAt || record.clientCreatedAt || record.createdAt || Date.now())
        });
        return record;
      },
      (fb) => fb.put(table, record)
    );
  }

  async putTogether(entries) {
    await this.init();
    if (this.fallback) return this.fallback.putTogether(entries);
    const rows = entries.map(({ table, record }) => ({
      table, record, key: String(record[TABLE_PRIMARY_KEYS[table]]),
      updatedAt: Number(record.updatedAt || record.clientCreatedAt || record.createdAt || Date.now())
    }));
    await AgnnuSqlite.bulkPut({ multiTable: true, entries: rows });
  }

  async bulkPut(table, records = []) {
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    const entries = records.filter(Boolean).map((record) => ({
      key: String(record[pk]),
      record,
      updatedAt: Number(record.updatedAt || record.clientCreatedAt || record.createdAt || Date.now())
    }));
    return this._withFallback(
      async () => {
        await AgnnuSqlite.bulkPut({ table, entries });
        return entries.length;
      },
      (fb) => fb.bulkPut(table, records)
    );
  }

  async delete(table, key) {
    return this._withFallback(
      () => AgnnuSqlite.deleteRecord({ table, key: String(key) }),
      (fb) => fb.delete(table, key)
    );
  }

  async query(table, criteria = {}) {
    return this._withFallback(
      async () => {
        const res = await AgnnuSqlite.queryRecords({
          table,
          where: criteria.where || null,
          orderBy: criteria.orderBy || null,
          desc: Boolean(criteria.desc),
          limit: Number(criteria.limit || 0),
          offset: Number(criteria.offset || 0)
        });
        return Array.isArray(res?.rows) ? res.rows : [];
      },
      (fb) => fb.query(table, criteria)
    );
  }

  async clear(table) {
    return this._withFallback(
      () => AgnnuSqlite.clearTable({ table }),
      (fb) => fb.clear(table)
    );
  }
}
