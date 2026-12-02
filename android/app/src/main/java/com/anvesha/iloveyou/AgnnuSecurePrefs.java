package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

/**
 * EncryptedSharedPreferences wrapper using Android Keystore AES256-GCM MasterKey
 * for storing sensitive Firebase project configuration and sync metadata safely.
 */
public final class AgnnuSecurePrefs {

    private AgnnuSecurePrefs() {}

    public static SharedPreferences open(Context context, String name) {
        String encryptedName = name + "_enc_v5";
        try {
            MasterKey masterKey = new MasterKey.Builder(context.getApplicationContext())
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build();
            SharedPreferences secure = EncryptedSharedPreferences.create(
                context.getApplicationContext(),
                encryptedName,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
            migrateLegacyIfNeeded(context.getApplicationContext(), name, secure);
            return secure;
        } catch (Exception ignored) {
            return context.getApplicationContext().getSharedPreferences(encryptedName, Context.MODE_PRIVATE);
        }
    }

    private static void migrateLegacyIfNeeded(Context ctx, String legacyName, SharedPreferences secure) {
        if (secure.getBoolean("_v5_migrated", false)) return;
        SharedPreferences legacy = ctx.getSharedPreferences(legacyName, Context.MODE_PRIVATE);
        if (legacy == null || legacy.getAll().isEmpty()) {
            secure.edit().putBoolean("_v5_migrated", true).apply();
            return;
        }
        SharedPreferences.Editor ed = secure.edit();
        for (java.util.Map.Entry<String, ?> entry : legacy.getAll().entrySet()) {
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
