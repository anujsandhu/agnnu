package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Thread-safe, cached EncryptedSharedPreferences wrapper using Android Keystore AES256-GCM MasterKey.
 * Falls back safely on any Keystore/Throwable error without ever crashing startup or background workers.
 */
public final class AgnnuSecurePrefs {

    private static final ConcurrentHashMap<String, SharedPreferences> CACHE = new ConcurrentHashMap<>();
    private static final Object INIT_LOCK = new Object();

    private AgnnuSecurePrefs() {}

    public static SharedPreferences open(Context context, String name) {
        if (context == null) {
            throw new IllegalArgumentException("Context cannot be null");
        }
        SharedPreferences cached = CACHE.get(name);
        if (cached != null) {
            return cached;
        }
        synchronized (INIT_LOCK) {
            cached = CACHE.get(name);
            if (cached != null) {
                return cached;
            }
            Context appCtx = context.getApplicationContext();
            String encryptedName = name + "_enc_v5";
            SharedPreferences resolved = null;
            try {
                MasterKey masterKey = new MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build();
                resolved = EncryptedSharedPreferences.create(
                    appCtx,
                    encryptedName,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                );
                migrateLegacyIfNeeded(appCtx, name, resolved);
            } catch (Throwable ignored) {
                resolved = appCtx.getSharedPreferences(encryptedName, Context.MODE_PRIVATE);
                try {
                    migrateLegacyIfNeeded(appCtx, name, resolved);
                } catch (Throwable ignoredFallback) {
                    resolved = appCtx.getSharedPreferences(name, Context.MODE_PRIVATE);
                }
            }
            CACHE.put(name, resolved);
            return resolved;
        }
    }

    private static void migrateLegacyIfNeeded(Context ctx, String legacyName, SharedPreferences target) {
        if (target == null || target.getBoolean("_v5_migrated", false)) return;
        SharedPreferences legacy = ctx.getSharedPreferences(legacyName, Context.MODE_PRIVATE);
        if (legacy == null || legacy.getAll().isEmpty()) {
            target.edit().putBoolean("_v5_migrated", true).apply();
            return;
        }
        SharedPreferences.Editor ed = target.edit();
        for (Map.Entry<String, ?> entry : legacy.getAll().entrySet()) {
            Object v = entry.getValue();
            if (v instanceof String) ed.putString(entry.getKey(), (String) v);
            else if (v instanceof Boolean) ed.putBoolean(entry.getKey(), (Boolean) v);
            else if (v instanceof Integer) ed.putInt(entry.getKey(), (Integer) v);
            else if (v instanceof Long) ed.putLong(entry.getKey(), (Long) v);
        }
        ed.putBoolean("_v5_migrated", true).apply();
        legacy.edit().clear().apply();
    }
}
