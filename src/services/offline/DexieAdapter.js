import Dexie from 'dexie';
import { DatabaseAdapter } from './DatabaseAdapter.js';
import { OFFLINE_DB_NAME, TABLE_PRIMARY_KEYS, V1_STORES, V2_STORES, V3_STORES } from './Schema.js';

/**
 * PWA / Web IndexedDB repository powered by Dexie.js with versioned schema migrations.
 */
export class DexieAdapter extends DatabaseAdapter {
  constructor(dbName = OFFLINE_DB_NAME) {
    super('dexie');
    this.dbName = dbName;
    this.db = null;
  }

  async init() {
    if (this.db) return this;
    const db = new Dexie(this.dbName);

    db.version(1).stores(V1_STORES);
    db.version(2)
      .stores(V2_STORES)
      .upgrade(async (tx) => {
        // Ensure deletedAt exists cleanly on v1 records migrated to v2
        for (const tbl of ['messages', 'memories', 'bucketLists', 'loveNotes']) {
          try {
            await tx.table(tbl).toCollection().modify((item) => {
              if (item && item.deletedAt === undefined) {
                item.deletedAt = null;
              }
            });
          } catch {
            // Ignore empty/fresh tables
          }
        }
      });

    db.version(3).stores(V3_STORES);

    await db.open();
    this.db = db;
    return this;
  }

  _table(name) {
    if (!this.db) throw new Error('DexieAdapter not initialized');
    return this.db.table(name);
  }

  async get(table, key) {
    await this.init();
    const row = await this._table(table).get(key);
    return row ?? null;
  }

  async getAll(table, { orderBy = null, desc = false, limit = 0, offset = 0 } = {}) {
    await this.init();
    const tbl = this._table(table);
    let rows;
    if (orderBy) {
      let col = tbl.orderBy(orderBy);
      if (desc) col = col.reverse();
      if (offset > 0) col = col.offset(offset);
      if (limit > 0) col = col.limit(limit);
      rows = await col.toArray();
      return rows;
    }
    rows = await tbl.toArray();
    if (offset > 0) rows = rows.slice(offset);
    if (limit > 0) rows = rows.slice(0, limit);
    return rows;
  }

  async put(table, record) {
    await this.init();
    const pk = TABLE_PRIMARY_KEYS[table] || 'id';
    if (record?.[pk] === undefined || record?.[pk] === null) {
      throw new Error(`Missing primary key "${pk}" for ${table}`);
    }
    await this._table(table).put(record);
    return record;
  }

  async bulkPut(table, records = []) {
    if (!records.length) return 0;
    await this.init();
    await this._table(table).bulkPut(records);
    return records.length;
  }

  async delete(table, key) {
    await this.init();
    await this._table(table).delete(key);
  }

  async query(table, { where = null, orderBy = null, desc = false, limit = 0, offset = 0 } = {}) {
    await this.init();
    const tbl = this._table(table);
    let collection;
    if (where && Object.keys(where).length > 0) {
      collection = tbl.where(where);
    } else if (orderBy) {
      collection = tbl.orderBy(orderBy);
      if (desc) collection = collection.reverse();
      if (offset > 0) collection = collection.offset(offset);
      if (limit > 0) collection = collection.limit(limit);
      return collection.toArray();
    } else {
      collection = tbl.toCollection();
    }

    let rows = await collection.toArray();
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
    await this.init();
    await this._table(table).clear();
  }

  async transaction(tables, fn) {
    await this.init();
    return this.db.transaction('rw', tables, fn);
  }

  async close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
