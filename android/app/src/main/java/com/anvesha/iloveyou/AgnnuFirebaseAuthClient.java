package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Manages Firebase Authentication ID & refresh tokens in EncryptedSharedPreferences
 * so native Android workers, widgets, and foreground services authenticate Firestore REST calls.
 */
public final class AgnnuFirebaseAuthClient {

    private static final String KEY_ID_TOKEN = "firebaseIdToken";
    private static final String KEY_REFRESH_TOKEN = "firebaseRefreshToken";
    private static final String KEY_EXPIRES_AT = "firebaseTokenExpiresAt";
    private static final long REFRESH_WINDOW_MS = 120_000L;
    private static final Object REFRESH_LOCK = new Object();

    private AgnnuFirebaseAuthClient() {}

    public static void saveTokens(Context ctx, String idToken, String refreshToken, long expiresAtMs) {
        if (ctx == null) return;
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        SharedPreferences.Editor ed = prefs.edit();
        if (idToken != null && !idToken.isEmpty()) {
            ed.putString(KEY_ID_TOKEN, idToken);
            long effectiveExpiry = expiresAtMs > 0L ? expiresAtMs : (System.currentTimeMillis() + 3300_000L);
            ed.putLong(KEY_EXPIRES_AT, effectiveExpiry);
        } else if (expiresAtMs > 0L) {
            ed.putLong(KEY_EXPIRES_AT, expiresAtMs);
        }
        if (refreshToken != null && !refreshToken.isEmpty()) {
            ed.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        ed.apply();
    }

    /**
     * Removes persisted Firebase credentials after the web session signs out.
     * Background workers must not continue using a previous user's refresh token.
     */
    public static void clearTokens(Context ctx) {
        if (ctx == null) return;
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        prefs.edit()
            .remove(KEY_ID_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_EXPIRES_AT)
            .apply();
    }

    public static boolean isTokenExpired(long expiresAtMs, long nowMs) {
        if (expiresAtMs <= 0L) return false;
        return (nowMs + REFRESH_WINDOW_MS) >= expiresAtMs;
    }

    public static String getValidIdToken(Context ctx, String apiKey) {
        return getValidIdToken(ctx, apiKey, false);
    }

    public static String forceRefreshIdToken(Context ctx, String apiKey) {
        return getValidIdToken(ctx, apiKey, true);
    }

    private static String getValidIdToken(Context ctx, String apiKey, boolean forceRefresh) {
        if (ctx == null) return "";
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        String idToken = prefs.getString(KEY_ID_TOKEN, "");
        String refreshToken = prefs.getString(KEY_REFRESH_TOKEN, "");
        long expiresAt = prefs.getLong(KEY_EXPIRES_AT, 0L);

        long now = System.currentTimeMillis();
        if (!forceRefresh && !idToken.isEmpty() && !isTokenExpired(expiresAt, now) && (expiresAt > 0L || refreshToken.isEmpty())) {
            return idToken;
        }
        if (refreshToken == null || refreshToken.isEmpty() || apiKey == null || apiKey.isEmpty()) {
            return idToken;
        }

        synchronized (REFRESH_LOCK) {
            String latestToken = prefs.getString(KEY_ID_TOKEN, "");
            long latestExp = prefs.getLong(KEY_EXPIRES_AT, 0L);
            if (!forceRefresh && !latestToken.isEmpty() && !isTokenExpired(latestExp, System.currentTimeMillis()) && latestExp > 0L) {
                return latestToken;
            }
            HttpURLConnection conn = null;
            try {
                String endpoint = String.format(
                    Locale.US,
                    "https://securetoken.googleapis.com/v1/token?key=%s",
                    URLEncoder.encode(apiKey, "UTF-8")
                );
                String formBody = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refreshToken, "UTF-8");
                conn = (HttpURLConnection) new URL(endpoint).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                conn.setDoOutput(true);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(formBody.getBytes(StandardCharsets.UTF_8));
                }
                if (conn.getResponseCode() == 200) {
                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line);
                        }
                    }
                    JSONObject json = new JSONObject(sb.toString());
                    String newId = json.optString("id_token", json.optString("access_token", ""));
                    String newRefresh = json.optString("refresh_token", refreshToken);
                    long expiresInSec = json.optLong("expires_in", 3600L);
                    long nextExpiresAt = System.currentTimeMillis() + (expiresInSec * 1000L);
                    if (!newId.isEmpty()) {
                        saveTokens(ctx, newId, newRefresh, nextExpiresAt);
                        return newId;
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        return idToken;
    }

    public static void applyAuthHeaders(Context ctx, HttpURLConnection conn, String apiKey) {
        applyAuthHeaders(ctx, conn, apiKey, false);
    }

    public static void applyAuthHeaders(Context ctx, HttpURLConnection conn, String apiKey, boolean forceRefresh) {
        if (conn == null) return;
        if (apiKey != null && !apiKey.isEmpty()) {
            conn.setRequestProperty("X-Goog-Api-Key", apiKey);
        }
        String bearer = getValidIdToken(ctx, apiKey, forceRefresh);
        if (bearer != null && !bearer.isEmpty()) {
            conn.setRequestProperty("Authorization", "Bearer " + bearer);
        }
    }
}
