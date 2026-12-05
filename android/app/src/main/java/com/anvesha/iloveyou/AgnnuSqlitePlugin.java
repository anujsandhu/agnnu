package com.anvesha.iloveyou;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Persistent native Android SQLite database backing AGNNU V5 offline tables & syncQueue.
 */
@CapacitorPlugin(name = "AgnnuSqlite")
public class AgnnuSqlitePlugin extends Plugin {

    private static final String DB_NAME = "agnnu_offline_v5.db";
    private static final int DB_VERSION = 2;

    private static class DbHelper extends SQLiteOpenHelper {
        DbHelper(Context ctx) {
            super(ctx.getApplicationContext(), DB_NAME, null, DB_VERSION);
        }

        @Override
        public void onCreate(SQLiteDatabase db) {
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS kv_records (" +
                "table_name TEXT NOT NULL," +
                "record_key TEXT NOT NULL," +
                "payload_json TEXT NOT NULL," +
                "updated_at INTEGER NOT NULL DEFAULT 0," +
                "PRIMARY KEY (table_name, record_key))"
            );
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_kv_table_updated ON kv_records (table_name, updated_at DESC)");
        }

        @Override
        public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
            onCreate(db);
        }
    }

    private static DbHelper sharedHelper;
    private final ExecutorService dbExecutor = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        dbExecutor.shutdown();
    }

    private static synchronized DbHelper getHelper(Context ctx) {
        if (sharedHelper == null) {
            sharedHelper = new DbHelper(ctx);
        }
        return sharedHelper;
    }

    public static int getPendingSyncCount(Context ctx) {
        try {
            SQLiteDatabase db = getHelper(ctx).getReadableDatabase();
            try (Cursor c = db.rawQuery(
                "SELECT COUNT(*) FROM kv_records WHERE table_name = 'syncQueue'",
                null
            )) {
                if (c.moveToFirst()) return c.getInt(0);
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    @PluginMethod
    public void initDatabase(PluginCall call) {
        dbExecutor.execute(() -> {
            try {
                getHelper(getContext()).getWritableDatabase();
                JSObject ret = new JSObject();
                ret.put("ready", true);
                ret.put("version", DB_VERSION);
                call.resolve(ret);
            } catch (Throwable t) {
                call.reject("SQLite init failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void getRecord(PluginCall call) {
        String table = call.getString("table", "");
        String key = call.getString("key", "");
        if (table.isEmpty() || key.isEmpty()) {
            call.resolve(new JSObject());
            return;
        }
        dbExecutor.execute(() -> {
            try {
                SQLiteDatabase db = getHelper(getContext()).getReadableDatabase();
                JSObject ret = new JSObject();
                try (Cursor c = db.rawQuery(
                    "SELECT payload_json FROM kv_records WHERE table_name = ? AND record_key = ? LIMIT 1",
                    new String[] { table, key }
                )) {
                    if (c.moveToFirst()) {
                        ret.put("record", new JSObject(c.getString(0)));
                    }
                }
                call.resolve(ret);
            } catch (Throwable t) {
                call.reject("SQLite read failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void putRecord(PluginCall call) {
        String table = call.getString("table", "");
        String key = call.getString("key", "");
        JSObject record = call.getObject("record");
        long updatedAt = call.getData().optLong("updatedAt", System.currentTimeMillis());
        if (table.isEmpty() || key.isEmpty() || record == null) {
            call.reject("Invalid putRecord arguments");
            return;
        }
        dbExecutor.execute(() -> {
            try {
                SQLiteDatabase db = getHelper(getContext()).getWritableDatabase();
                ContentValues cv = new ContentValues();
                cv.put("table_name", table);
                cv.put("record_key", key);
                cv.put("payload_json", record.toString());
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("kv_records", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                if ("syncQueue".equals(table)) {
                    AgnnuSyncWorker.enqueueImmediateWhenConnected(getContext());
                }
                call.resolve(new JSObject().put("ok", true));
            } catch (Throwable t) {
                call.reject("SQLite put failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void bulkPut(PluginCall call) {
        String table = call.getString("table", "");
        JSArray entries = call.getArray("entries");
        boolean multiTable = Boolean.TRUE.equals(call.getBoolean("multiTable", false));
        if ((!multiTable && table.isEmpty()) || entries == null) {
            call.resolve(new JSObject().put("count", 0));
            return;
        }
        dbExecutor.execute(() -> {
            try {
                SQLiteDatabase db = getHelper(getContext()).getWritableDatabase();
                db.beginTransaction();
                int count = 0;
                boolean queued = false;
                try {
                    for (int i = 0; i < entries.length(); i++) {
                        JSONObject item = entries.optJSONObject(i);
                        if (item == null) throw new IllegalArgumentException("Missing entry");
                        String key = item.optString("key", "");
                        JSONObject rec = item.optJSONObject("record");
                        long updatedAt = item.optLong("updatedAt", System.currentTimeMillis());
                        String targetTable = multiTable ? item.getString("table") : table;
                        if (key.isEmpty() || targetTable.isEmpty() || rec == null) throw new IllegalArgumentException("Invalid entry");
                        ContentValues cv = new ContentValues();
                        cv.put("table_name", targetTable);
                        cv.put("record_key", key);
                        cv.put("payload_json", rec.toString());
                        cv.put("updated_at", updatedAt);
                        if (db.insertWithOnConflict("kv_records", null, cv, SQLiteDatabase.CONFLICT_REPLACE) < 0) throw new IllegalStateException("SQLite write failed");
                        queued |= "syncQueue".equals(targetTable) && "LOCAL_PENDING".equals(rec.optString("status"));
                        count++;
                    }
                    db.setTransactionSuccessful();
                } finally {
                    db.endTransaction();
                }
                if (queued) AgnnuSyncWorker.enqueueImmediateWhenConnected(getContext());
                call.resolve(new JSObject().put("count", count));
            } catch (Throwable t) {
                call.reject("SQLite bulkPut failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void deleteRecord(PluginCall call) {
        String table = call.getString("table", "");
        String key = call.getString("key", "");
        dbExecutor.execute(() -> {
            try {
                if (!table.isEmpty() && !key.isEmpty()) {
                    SQLiteDatabase db = getHelper(getContext()).getWritableDatabase();
                    db.delete("kv_records", "table_name = ? AND record_key = ?", new String[] { table, key });
                }
                call.resolve(new JSObject().put("ok", true));
            } catch (Throwable t) {
                call.reject("SQLite delete failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void clearTable(PluginCall call) {
        String table = call.getString("table", "");
        dbExecutor.execute(() -> {
            try {
                if (!table.isEmpty()) {
                    SQLiteDatabase db = getHelper(getContext()).getWritableDatabase();
                    db.delete("kv_records", "table_name = ?", new String[] { table });
                }
                call.resolve(new JSObject().put("ok", true));
            } catch (Throwable t) {
                call.reject("SQLite clear failed: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void queryRecords(PluginCall call) {
        String table = call.getString("table", "");
        JSObject where = call.getObject("where");
        String orderBy = call.getString("orderBy");
        boolean desc = Boolean.TRUE.equals(call.getBoolean("desc", false));
        int limit = call.getInt("limit", 0);
        int offset = call.getInt("offset", 0);

        if (table.isEmpty()) {
            call.resolve(new JSObject().put("rows", new JSArray()));
            return;
        }

        dbExecutor.execute(() -> {
            JSArray rows = new JSArray();
            try {
                SQLiteDatabase db = getHelper(getContext()).getReadableDatabase();
                String sql = "SELECT payload_json FROM kv_records WHERE table_name = ? ORDER BY updated_at " + (desc ? "DESC" : "ASC");
                try (Cursor c = db.rawQuery(sql, new String[] { table })) {
                    int skipped = 0;
                    while (c.moveToNext()) {
                        JSObject obj = new JSObject(c.getString(0));
                        if (where != null && !matchesWhere(obj, where)) {
                            continue;
                        }
                        if (skipped < offset) {
                            skipped++;
                            continue;
                        }
                        rows.put(obj);
                        if (limit > 0 && rows.length() >= limit) {
                            break;
                        }
                    }
                }
                call.resolve(new JSObject().put("rows", rows));
            } catch (Throwable t) {
                call.reject("SQLite query failed: " + t.getMessage());
            }
        });
    }

    private boolean matchesWhere(JSObject obj, JSObject where) {
        Iterator<String> keys = where.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            Object expected = where.opt(k);
            Object actual = obj.opt(k);
            if (expected == null && actual != null) return false;
            if (expected != null && !String.valueOf(expected).equals(String.valueOf(actual))) return false;
        }
        return true;
    }
}
