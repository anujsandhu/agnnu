import { OFFLINE_DB_VERSION, TABLE_NAMES, TABLE_PRIMARY_KEYS } from './Schema.js';

/**
 * Shared repository interface implemented by DexieAdapter, SQLiteAdapter, and MemoryDatabaseAdapter.
 */
export class DatabaseAdapter {
  constructor(name = 'base') {
    this.adapterName = name;
    this.schemaVersion = OFFLINE_DB_VERSION;
  }

  async init() {
    return this;
  }

  async get(_table, _key) {
    throw new Error(`${this.adapterName}.get not implemented`);
  }

  async getAll(_table, _opts = {}) {
    throw new Error(`${this.adapterName}.getAll not implemented`);
  }

  async put(_table, _record) {
    throw new Error(`${this.adapterName}.put not implemented`);
  }

  async bulkPut(_table, _records = []) {
    throw new Error(`${this.adapterName}.bulkPut not implemented`);
  }

  async delete(_table, _key) {
    throw new Error(`${this.adapterName}.delete not implemented`);
  }

  async query(_table, _criteria = {}) {
    throw new Error(`${this.adapterName}.query not implemented`);
  }

  async count(_table, _criteria = {}) {
    const rows = await this.query(_table, _criteria);
    return rows.length;
  }

  async clear(_table) {
    throw new Error(`${this.adapterName}.clear not implemented`);
  }

  async putTogether(entries) {
    const tables = [...new Set(entries.map(entry => entry.table))];
    await this.transaction(tables, async () => {
      for (const { table, record } of entries) await this.put(table, record);
    });
  }

  async transaction(_tables, fn) {
    return fn();
  }

  async close() {}
}

/**
 * Deterministic pure-JS in-memory adapter used in headless tests or restricted environments.
 */
export class MemoryDatabaseAdapter extends DatabaseAdapter {
  constructor() {
    super('memory');
    this.stores = new Map();
    for (const table of TABLE_NAMES) {
      this.stores.set(table, new Map());
    }
  }

  _tableMap(table) {
    if (!this.stores.has(table)) this.stores.set(table, new Map());
    return this.stores.get(table);
  }

  _keyOf(table, record) {
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    return record?.[pk];
  }

  async get(table, key) {
    return this._tableMap(table).get(key) ?? null;
  }

  async getAll(table, { orderBy = null, desc = false, limit = 0, offset = 0 } = {}) {
    let rows = Array.from(this._tableMap(table).values());
    if (orderBy) {
      rows.sort((a, b) => {
        const av = a?.[orderBy] ?? 0;
        const bv = b?.[orderBy] ?? 0;
        if (av === bv) return 0;
        return desc ? (bv > av ? 1 : -1) : (av > bv ? 1 : -1);
      });
    }
    if (offset > 0) rows = rows.slice(offset);
    if (limit > 0) rows = rows.slice(0, limit);
    return rows;
  }

  async put(table, record) {
    const key = this._keyOf(table, record);
    if (key === undefined || key === null) throw new Error(`Missing primary key for ${table}`);
    const clone = structuredClone(record);
    this._tableMap(table).set(key, clone);
    return clone;
  }

  async bulkPut(table, records = []) {
    for (const rec of records) {
      if (rec) await this.put(table, rec);
    }
    return records.length;
  }

  async delete(table, key) {
    this._tableMap(table).delete(key);
  }

  async query(table, { where = null, orderBy = null, desc = false, limit = 0, offset = 0 } = {}) {
    let rows = Array.from(this._tableMap(table).values());
    if (where && typeof where === 'object') {
      const entries = Object.entries(where);
      rows = rows.filter((row) => entries.every(([k, v]) => row?.[k] === v));
    }
    if (orderBy) {
      rows.sort((a, b) => {
        const av = a?.[orderBy] ?? 0;
        const bv = b?.[orderBy] ?? 0;
        if (av === bv) return 0;
        return desc ? (bv > av ? 1 : -1) : (av > bv ? 1 : -1);
      });
    }
    if (offset > 0) rows = rows.slice(offset);
    if (limit > 0) rows = rows.slice(0, limit);
    return rows;
  }

  async clear(table) {
    this._tableMap(table).clear();
  }
}
