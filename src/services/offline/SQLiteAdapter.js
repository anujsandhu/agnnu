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

  async get(table, key) {
    await this.init();
    if (this.fallback) return this.fallback.get(table, key);
    const res = await AgnnuSqlite.getRecord({ table, key: String(key) });
    return res?.record || null;
  }

  async getAll(table, opts = {}) {
    await this.init();
    if (this.fallback) return this.fallback.getAll(table, opts);
    const res = await AgnnuSqlite.queryRecords({ table, ...opts });
    return Array.isArray(res?.rows) ? res.rows : [];
  }

  async put(table, record) {
    await this.init();
    if (this.fallback) return this.fallback.put(table, record);
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    const key = record?.[pk];
    if (key === undefined || key === null) throw new Error(`Missing key "${pk}" for ${table}`);
    await AgnnuSqlite.putRecord({
      table,
      key: String(key),
      record,
      updatedAt: Number(record.updatedAt || record.clientCreatedAt || record.createdAt || Date.now())
    });
    return record;
  }

  async bulkPut(table, records = []) {
    await this.init();
    if (this.fallback) return this.fallback.bulkPut(table, records);
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    const entries = records.filter(Boolean).map((record) => ({
      key: String(record[pk]),
      record,
      updatedAt: Number(record.updatedAt || record.clientCreatedAt || record.createdAt || Date.now())
    }));
    await AgnnuSqlite.bulkPut({ table, entries });
    return entries.length;
  }

  async delete(table, key) {
    await this.init();
    if (this.fallback) return this.fallback.delete(table, key);
    await AgnnuSqlite.deleteRecord({ table, key: String(key) });
  }

  async query(table, criteria = {}) {
    await this.init();
    if (this.fallback) return this.fallback.query(table, criteria);
    const res = await AgnnuSqlite.queryRecords({
      table,
      where: criteria.where || null,
      orderBy: criteria.orderBy || null,
      desc: Boolean(criteria.desc),
      limit: Number(criteria.limit || 0),
      offset: Number(criteria.offset || 0)
    });
    return Array.isArray(res?.rows) ? res.rows : [];
  }

  async clear(table) {
    await this.init();
    if (this.fallback) return this.fallback.clear(table);
    await AgnnuSqlite.clearTable({ table });
  }
}
