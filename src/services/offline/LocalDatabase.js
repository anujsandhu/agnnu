import { MemoryDatabaseAdapter } from './DatabaseAdapter.js';
import { DexieAdapter } from './DexieAdapter.js';
import { SQLiteAdapter } from './SQLiteAdapter.js';
import { OFFLINE_DB_VERSION, TABLE_NAMES } from './Schema.js';

const isCapacitorNative = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

const hasIndexedDb = () =>
  typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';

/**
 * Unified singleton offline database facade hiding IndexedDB/Dexie/SQLite differences from UI components.
 */
class LocalDatabaseManager {
  constructor() {
    this.adapter = null;
    this.initPromise = null;
    this.listeners = new Map();
    this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('agnnu_v5_db_events') : null;
    this.bc?.unref?.();
    if (this.bc) {
      this.bc.onmessage = (e) => {
        const table = e?.data?.table;
        if (table) this._notifyLocal(table);
      };
    }
  }

  setAdapter(customAdapter) {
    this.adapter = customAdapter;
    this.initPromise = null;
  }

  async getAdapter() {
    if (this.adapter) {
      await this.adapter.init();
      return this.adapter;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      let chosen;
      if (isCapacitorNative()) {
        chosen = new SQLiteAdapter();
      } else if (hasIndexedDb()) {
        chosen = new DexieAdapter();
      } else {
        chosen = new MemoryDatabaseAdapter();
      }
      await chosen.init();
      this.adapter = chosen;
      await this.migrateLegacyLocalStorage(chosen);
      return chosen;
    })();

    return this.initPromise;
  }

  /**
   * One-time non-destructive import of pre-V5 localStorage snapshots into structured LocalDatabase tables.
   */
  async migrateLegacyLocalStorage(adapter) {
    try {
      if (typeof localStorage === 'undefined') return;
      const done = await adapter.get('syncMetadata', 'v5_legacy_migrated');
      if (done?.version >= OFFLINE_DB_VERSION) return;

      const parse = (k) => {
        try {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      };

      const notes = parse('anvesha_love_notes_v1');
      if (Array.isArray(notes) && notes.length) {
        await adapter.bulkPut(
          'loveNotes',
          notes.map((n) => ({ ...n, version: n.version || 1, syncStatus: n.syncStatus || 'SYNCED', deletedAt: null }))
        );
      }

      const bucket = parse('anvesha_bucket_list_v1');
      if (Array.isArray(bucket) && bucket.length) {
        await adapter.bulkPut(
          'bucketLists',
          bucket.map((b) => ({ ...b, syncStatus: b.syncStatus || 'SYNCED', deletedAt: null }))
        );
      }

      const checkins = parse('anvesha_daily_checkins_v1');
      if (Array.isArray(checkins) && checkins.length) {
        const flat = [];
        for (const day of checkins) {
          for (const slot of ['morning', 'evening']) {
            for (const who of ['anuj', 'anvesha']) {
              const entry = day?.[slot]?.[who];
              if (entry?.imageUrl) {
                flat.push({
                  id: `${day.dateKey}_${slot}_${who}`,
                  dateKey: day.dateKey,
                  slot,
                  who,
                  ...entry,
                  clientCreatedAt: entry.at || Date.now(),
                  syncStatus: 'SYNCED'
                });
              }
            }
          }
        }
        if (flat.length) await adapter.bulkPut('checkins', flat);
      }

      const couple = parse('anvesha_couple_state_v1');
      if (couple?.moods) {
        for (const partnerId of ['anuj', 'anvesha']) {
          if (couple.moods[partnerId]) {
            await adapter.put('moods', {
              partnerId,
              mood: couple.moods[partnerId],
              updatedAt: couple.presence?.[partnerId]?.lastSeenAt || Date.now(),
              syncStatus: 'SYNCED'
            });
          }
        }
      }
      if (Array.isArray(couple?.whisperHistory) && couple.whisperHistory.length) {
        const msgs = couple.whisperHistory
          .filter((w) => w?.id && w.id !== 'w-default' && w?.text)
          .map((w) => ({
            messageId: w.id,
            legacyWhisper: true,
            conversationId: 'main',
            senderId: w.from || 'anuj',
            messageType: 'text',
            text: w.text,
            attachmentIds: [],
            clientCreatedAt: w.at || w.createdAt || Date.now(),
            serverCreatedAt: w.at || w.createdAt || Date.now(),
            editedAt: null,
            deletedAt: null,
            deliveryStatus: 'DELIVERED',
            replyToMessageId: null,
            syncStatus: 'SYNCED'
          }));
        if (msgs.length) await adapter.bulkPut('messages', msgs);
      }

      const portraits = parse('anvesha_remote_portraits_v1');
      if (Array.isArray(portraits) && portraits.length) {
        await adapter.bulkPut(
          'memories',
          portraits.map((p) => ({ ...p, syncStatus: 'SYNCED', deletedAt: null }))
        );
      }

      for (const role of ['anuj', 'anvesha']) {
        const study = parse(`agnnu_study_data_v1_${role}`);
        if (study && typeof study === 'object') {
          await adapter.put('studyData', {
            key: `study_${role}`,
            role,
            data: study,
            updatedAt: Date.now(),
            syncStatus: 'SYNCED'
          });
        }
      }

      await adapter.put('syncMetadata', {
        key: 'v5_legacy_migrated',
        version: OFFLINE_DB_VERSION,
        migratedAt: Date.now(),
        updatedAt: Date.now()
      });
    } catch {
      // Non-fatal migration error
    }
  }

  _notifyLocal(table) {
    this.listeners.get(table)?.forEach((fn) => {
      try {
        fn(table);
      } catch {
        // Ignore subscriber error
      }
    });
  }

  _emitChange(table) {
    this._notifyLocal(table);
    this.bc?.postMessage({ table });
  }

  subscribe(table, listener) {
    if (!this.listeners.has(table)) this.listeners.set(table, new Set());
    this.listeners.get(table).add(listener);
    return () => this.listeners.get(table)?.delete(listener);
  }

  async get(table, key) {
    const db = await this.getAdapter();
    return db.get(table, key);
  }

  async getAll(table, opts = {}) {
    const db = await this.getAdapter();
    return db.getAll(table, opts);
  }

  async query(table, criteria = {}) {
    const db = await this.getAdapter();
    return db.query(table, criteria);
  }

  async put(table, record) {
    const db = await this.getAdapter();
    const res = await db.put(table, record);
    this._emitChange(table);
    return res;
  }

  async putTogether(entries) {
    const db = await this.getAdapter();
    await db.putTogether(entries);
    for (const table of new Set(entries.map(entry => entry.table))) this._emitChange(table);
  }

  async bulkPut(table, records = []) {
    const db = await this.getAdapter();
    const count = await db.bulkPut(table, records);
    if (count > 0) this._emitChange(table);
    return count;
  }

  async delete(table, key) {
    const db = await this.getAdapter();
    await db.delete(table, key);
    this._emitChange(table);
  }

  async count(table, criteria = {}) {
    const db = await this.getAdapter();
    return db.count(table, criteria);
  }

  async clearAll() {
    const db = await this.getAdapter();
    for (const table of TABLE_NAMES) {
      await db.clear(table);
      this._emitChange(table);
    }
  }
}

export const LocalDatabase = new LocalDatabaseManager();
export { MemoryDatabaseAdapter, DexieAdapter, SQLiteAdapter };
