package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.location.Location;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Persistent local snapshot & album-image cache backing AgnnuCoupleWidgetProvider.
 * Survives offline restarts and updates from foreground UI, WorkManager, and PartnerSyncService.
 */
public final class AgnnuWidgetStore {

    private static final String WIDGET_PREFS = "agnnu_widget_snapshot_v1";
    private static final String WIDGET_PHOTO_FILE = "agnnu_widget_photo.jpg";
    private static final String DEFAULT_ASSET_PHOTO = "public/4316140A-7135-4D72-A9FE-65826D973A9C_1_105_c.jpeg";
    private static final ExecutorService MEDIA_EXEC = Executors.newSingleThreadExecutor();

    private AgnnuWidgetStore() {}

    public static final class Snapshot {
        public final String partnerName;
        public final String dayLabel;
        public final String nextEventLabel;
        public final String statusLine;
        public final String moodLine;
        public final String metaLine;
        public final String dailyStatusLine;
        public final String whisperText;
        public final String whisperMeta;
        public final String albumLabel;
        public final int batteryPct;
        public final boolean charging;
        public final boolean dndActive;
        public final String ringerMode;

        Snapshot(
            String partnerName,
            String dayLabel,
            String nextEventLabel,
            String statusLine,
            String moodLine,
            String metaLine,
            String dailyStatusLine,
            String whisperText,
            String whisperMeta,
            String albumLabel,
            int batteryPct,
            boolean charging,
            boolean dndActive,
            String ringerMode
        ) {
            this.partnerName = partnerName;
            this.dayLabel = dayLabel;
            this.nextEventLabel = nextEventLabel;
            this.statusLine = statusLine;
            this.moodLine = moodLine;
            this.metaLine = metaLine;
            this.dailyStatusLine = dailyStatusLine;
            this.whisperText = whisperText;
            this.whisperMeta = whisperMeta;
            this.albumLabel = albumLabel;
            this.batteryPct = batteryPct;
            this.charging = charging;
            this.dndActive = dndActive;
            this.ringerMode = ringerMode;
        }
    }

    public static void saveFromForeground(
        Context ctx,
        String partnerName,
        String dayLabel,
        boolean partnerOnline,
        long partnerLastSeenAt,
        int batteryPct,
        boolean charging,
        String ringerMode,
        boolean dndActive,
        String mood,
        String distanceLabel,
        String dailyStatusLine,
        String nextEventLabel,
        String whisperText,
        String whisperSender,
        long whisperAt,
        String albumImageUrl,
        String albumLabel
    ) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        SharedPreferences sp = appCtx.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit();
        if (partnerName != null && !partnerName.isEmpty()) ed.putString("partnerName", partnerName);
        if (dayLabel != null && !dayLabel.isEmpty()) ed.putString("dayLabel", dayLabel);
        ed.putBoolean("partnerOnline", partnerOnline);
        if (partnerLastSeenAt > 0) ed.putLong("partnerLastSeenAt", partnerLastSeenAt);
        if (batteryPct >= 0) ed.putInt("batteryPct", batteryPct);
        ed.putBoolean("charging", charging);
        ed.putBoolean("dndActive", dndActive);
        if (ringerMode != null && !ringerMode.isEmpty()) ed.putString("ringerMode", ringerMode);
        if (mood != null && !mood.isEmpty()) ed.putString("mood", mood);
        if (distanceLabel != null) ed.putString("distanceLabel", distanceLabel);
        if (dailyStatusLine != null && !dailyStatusLine.isEmpty()) ed.putString("dailyStatusLine", dailyStatusLine);
        if (nextEventLabel != null) ed.putString("nextEventLabel", nextEventLabel);
        if (whisperText != null && !whisperText.isEmpty()) {
            ed.putString("whisperText", whisperText);
            if (whisperSender != null) ed.putString("whisperSender", whisperSender);
            if (whisperAt > 0) ed.putLong("whisperAt", whisperAt);
        }
        if (albumLabel != null && !albumLabel.isEmpty()) {
            ed.putString("albumLabel", albumLabel);
        }
        ed.putLong("updatedAt", System.currentTimeMillis());
        ed.apply();

        if (albumImageUrl != null && !albumImageUrl.isEmpty()) {
            String prevKey = sp.getString("albumImageKey", "");
            String nextKey = String.valueOf(albumImageUrl.hashCode()) + ":" + albumImageUrl.length();
            if (!nextKey.equals(prevKey) || !new File(appCtx.getFilesDir(), WIDGET_PHOTO_FILE).exists()) {
                MEDIA_EXEC.execute(() -> {
                    if (cacheAlbumPhotoSync(appCtx, albumImageUrl)) {
                        sp.edit().putString("albumImageKey", nextKey).apply();
                        AgnnuCoupleWidgetProvider.refreshAll(appCtx);
                    }
                });
            }
        }
    }

    public static void clearDistanceOnIdentityChange(Context ctx) {
        if (ctx == null) return;
        SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        sp.edit().putString("distanceLabel", "").apply();
    }

    public static void updateFromFirestoreFields(Context ctx, JSONObject fields, String me, String partnerId, String defaultPartnerName) {
        if (ctx == null || fields == null) return;
        long now = System.currentTimeMillis();
        SharedPreferences bgPrefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        String myDeviceId = bgPrefs.getString("deviceId", "");
        SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit();

        String partnerName = defaultPartnerName != null && !defaultPartnerName.isEmpty()
            ? defaultPartnerName
            : ("anvesha".equals(partnerId) ? "Anvesha" : "Anuj");
        JSONObject pProfile = getMapFields(getMapFields(fields, "profiles"), partnerId);
        if (pProfile != null) {
            String dn = optString(pProfile, "displayName");
            if (!dn.isEmpty()) partnerName = dn;
        }
        ed.putString("partnerName", partnerName);

        JSONObject pPres = getMapFields(getMapFields(fields, "presence"), partnerId);
        boolean pPresPoisoned = isPoisonedEntry(pPres, me, myDeviceId);
        boolean pOnline = false;
        long pLastSeen = 0;
        if (pPres != null && !pPresPoisoned) {
            pOnline = optBool(pPres, "online");
            pLastSeen = optLong(pPres, "lastSeenAt");
        }
        ed.putBoolean("partnerOnline", pOnline && (now - pLastSeen) < 90_000L);
        if (pLastSeen > 0) ed.putLong("partnerLastSeenAt", pLastSeen);

        JSONObject moods = getMapFields(fields, "moods");
        if (moods != null) {
            String mood = optString(moods, partnerId);
            if (!mood.isEmpty()) ed.putString("mood", mood);
        }

        JSONObject dev = getMapFields(getMapFields(fields, "deviceStatus"), partnerId);
        if (dev != null && !isPoisonedEntry(dev, me, myDeviceId)) {
            int pct = (int) optLong(dev, "batteryPct");
            if (pct > 0) ed.putInt("batteryPct", pct);
            ed.putBoolean("charging", optBool(dev, "charging"));
            ed.putBoolean("dndActive", optBool(dev, "dndActive"));
            String ringer = optString(dev, "ringerMode");
            if (!ringer.isEmpty()) ed.putString("ringerMode", ringer);
        }

        String nextDistanceLabel = "";
        JSONObject locs = getMapFields(fields, "locations");
        if (locs != null) {
            JSONObject myLoc = getMapFields(locs, me);
            JSONObject pLoc = getMapFields(locs, partnerId);
            if (myLoc != null && pLoc != null && !isPoisonedEntry(pLoc, me, myDeviceId)) {
                double lat1 = optDouble(myLoc, "lat");
                double lng1 = optDouble(myLoc, "lng");
                double lat2 = optDouble(pLoc, "lat");
                double lng2 = optDouble(pLoc, "lng");
                if (lat1 != 0 && lng1 != 0 && lat2 != 0 && lng2 != 0) {
                    float[] res = new float[1];
                    Location.distanceBetween(lat1, lng1, lat2, lng2, res);
                    double km = res[0] / 1000.0;
                    if (km < 0.08) nextDistanceLabel = "Right beside you 🤍";
                    else if (km < 1.0) nextDistanceLabel = Math.round(km * 1000.0) + " m";
                    else if (km < 10.0) nextDistanceLabel = String.format(Locale.US, "%.1f km", km);
                    else nextDistanceLabel = Math.round(km) + " km";
                }
            }
        }
        ed.putString("distanceLabel", nextDistanceLabel);

        JSONObject sw = getMapFields(fields, "secretWhisper");
        if (sw != null) {
            String wId = optString(sw, "id");
            String wText = optString(sw, "text");
            String wFrom = optString(sw, "from");
            long wAt = Math.max(optLong(sw, "at"), optLong(sw, "createdAt"));
            if (!"w-default".equals(wId) && !wText.isEmpty()) {
                ed.putString("whisperText", wText);
                ed.putString("whisperSender", "anuj".equals(wFrom) ? "Anuj" : ("anvesha".equals(wFrom) ? "Anvesha" : partnerName));
                if (wAt > 0) ed.putLong("whisperAt", wAt);
            }
        }

        ed.putLong("updatedAt", now);
        ed.apply();
    }

    public static void refreshLatestAlbumFromFirestore(Context ctx, String projectId, String apiKey) {
        if (ctx == null || projectId == null || projectId.isEmpty() || apiKey == null || apiKey.isEmpty()) return;
        Context appCtx = ctx.getApplicationContext();
        HttpURLConnection conn = null;
        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents:runQuery",
                projectId
            );
            String queryJson = "{\"structuredQuery\":{\"from\":[{\"collectionId\":\"portraits\"}],\"orderBy\":[{\"field\":{\"fieldPath\":\"createdAt\"},\"direction\":\"DESCENDING\"}],\"limit\":1}}";
            conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("POST");
            AgnnuFirebaseAuthClient.applyAuthHeaders(appCtx, conn, apiKey);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setDoOutput(true);
            conn.getOutputStream().write(queryJson.getBytes("UTF-8"));
            if (conn.getResponseCode() != 200) return;

            byte[] bytes = readAllBytes(conn.getInputStream());
            JSONArray arr = new JSONArray(new String(bytes, "UTF-8"));
            if (arr.length() == 0) return;
            JSONObject first = arr.optJSONObject(0);
            JSONObject doc = first != null ? first.optJSONObject("document") : null;
            JSONObject fields = doc != null ? doc.optJSONObject("fields") : null;
            if (fields == null) return;

            String imageUrl = optString(fields, "imageUrl");
            String label = optString(fields, "label");
            SharedPreferences sp = appCtx.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
            if (!label.isEmpty()) {
                sp.edit().putString("albumLabel", label).apply();
            }
            if (!imageUrl.isEmpty()) {
                String nextKey = String.valueOf(imageUrl.hashCode()) + ":" + imageUrl.length();
                String prevKey = sp.getString("albumImageKey", "");
                if (!nextKey.equals(prevKey) || !new File(appCtx.getFilesDir(), WIDGET_PHOTO_FILE).exists()) {
                    if (cacheAlbumPhotoSync(appCtx, imageUrl)) {
                        sp.edit().putString("albumImageKey", nextKey).apply();
                    }
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static Bitmap readAlbumBitmap(Context ctx) {
        if (ctx == null) return null;
        Context appCtx = ctx.getApplicationContext();
        Bitmap raw = null;
        File cachedFile = new File(appCtx.getFilesDir(), WIDGET_PHOTO_FILE);
        if (cachedFile.exists()) {
            try {
                raw = BitmapFactory.decodeFile(cachedFile.getAbsolutePath());
            } catch (Throwable ignored) {
            }
        }
        if (raw == null) {
            try (InputStream is = appCtx.getAssets().open(DEFAULT_ASSET_PHOTO)) {
                raw = decodeSampledBytes(readAllBytes(is), 260, 320);
            } catch (Throwable ignored) {
            }
        }
        if (raw == null) return null;
        Bitmap rounded = toRoundedWidgetBitmap(raw, 240, 260, 28f);
        if (rounded != raw && !raw.isRecycled()) {
            raw.recycle();
        }
        return rounded;
    }

    private static boolean cacheAlbumPhotoSync(Context ctx, String source) {
        try {
            byte[] rawBytes = null;
            if (source.startsWith("data:image/")) {
                int comma = source.indexOf(',');
                if (comma > 0) {
                    rawBytes = Base64.decode(source.substring(comma + 1), Base64.DEFAULT);
                }
            } else if (source.startsWith("https://") || source.startsWith("http://")) {
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(source).openConnection();
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(8000);
                    if (conn.getResponseCode() == 200) {
                        rawBytes = readAllBytes(conn.getInputStream());
                    }
                } finally {
                    if (conn != null) conn.disconnect();
                }
            } else if (source.startsWith("/")) {
                try (InputStream is = ctx.getAssets().open("public" + source)) {
                    rawBytes = readAllBytes(is);
                }
            }

            if (rawBytes == null || rawBytes.length == 0) return false;
            Bitmap decoded = decodeSampledBytes(rawBytes, 280, 340);
            if (decoded == null) return false;

            File outFile = new File(ctx.getFilesDir(), WIDGET_PHOTO_FILE);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                decoded.compress(Bitmap.CompressFormat.JPEG, 86, fos);
            }
            decoded.recycle();
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static Bitmap decodeSampledBytes(byte[] data, int reqW, int reqH) {
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, opts);
        int inSampleSize = 1;
        while ((opts.outHeight / inSampleSize) > reqH * 2 || (opts.outWidth / inSampleSize) > reqW * 2) {
            inSampleSize *= 2;
        }
        opts.inJustDecodeBounds = false;
        opts.inSampleSize = Math.max(1, inSampleSize);
        return BitmapFactory.decodeByteArray(data, 0, data.length, opts);
    }

    private static Bitmap toRoundedWidgetBitmap(Bitmap src, int targetW, int targetH, float radiusPx) {
        Bitmap output = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        RectF dst = new RectF(0, 0, targetW, targetH);
        canvas.drawRoundRect(dst, radiusPx, radiusPx, paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));

        float srcAspect = (float) src.getWidth() / Math.max(1, src.getHeight());
        float dstAspect = (float) targetW / targetH;
        Rect srcRect;
        if (srcAspect > dstAspect) {
            int cropW = Math.round(src.getHeight() * dstAspect);
            int x = Math.max(0, (src.getWidth() - cropW) / 2);
            srcRect = new Rect(x, 0, x + cropW, src.getHeight());
        } else {
            int cropH = Math.round(src.getWidth() / dstAspect);
            int y = Math.max(0, (src.getHeight() - cropH) / 2);
            srcRect = new Rect(0, y, src.getWidth(), y + cropH);
        }
        canvas.drawBitmap(src, srcRect, dst, paint);
        return output;
    }

    private static byte[] readAllBytes(InputStream is) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) {
            bos.write(buf, 0, n);
            if (bos.size() > 6 * 1024 * 1024) break;
        }
        return bos.toByteArray();
    }

    public static Snapshot read(Context ctx) {
        SharedPreferences bgPrefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        String defaultPartner = bgPrefs.getString("partnerName", "Anvesha");

        SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        String partnerName = sp.getString("partnerName", defaultPartner);
        if (partnerName == null || partnerName.isEmpty()) partnerName = "Partner";

        String dayLabel = sp.getString("dayLabel", "");
        if (dayLabel == null || dayLabel.isEmpty()) {
            dayLabel = computeIstDayBadge();
        }
        String nextEventLabel = sp.getString("nextEventLabel", "");

        long now = System.currentTimeMillis();
        boolean online = sp.getBoolean("partnerOnline", false);
        long lastSeen = sp.getLong("partnerLastSeenAt", 0);
        boolean activeNow = online && lastSeen > 0 && (now - lastSeen) < 90_000L;

        String statusLine;
        if (activeNow) {
            statusLine = "🟢 Online";
        } else if (lastSeen > 0) {
            statusLine = formatRelative(lastSeen);
        } else {
            long updatedAt = sp.getLong("updatedAt", 0);
            statusLine = updatedAt > 0 ? formatRelative(updatedAt) : partnerName;
        }

        String mood = sp.getString("mood", "Happy 😊");
        String moodLine = partnerName + " · " + mood;

        int battery = sp.getInt("batteryPct", -1);
        boolean charging = sp.getBoolean("charging", false);
        boolean dndActive = sp.getBoolean("dndActive", false);
        String ringerMode = sp.getString("ringerMode", "");
        String dist = sp.getString("distanceLabel", "");
        StringBuilder meta = new StringBuilder();
        if (!dist.isEmpty()) meta.append(dist);
        if (battery > 0) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append(battery).append(charging ? "% ⚡" : "% 🔋");
        }
        if (dndActive) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append("DND");
        } else if ("silent".equals(ringerMode)) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append("🔕 Silent");
        } else if ("vibrate".equals(ringerMode)) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append("📳 Vibrate");
        }

        String dailyStatusLine = sp.getString("dailyStatusLine", "☀️ Daily photo check-in");

        String whisperText = sp.getString("whisperText", "Open Agnnu to send a whisper 💌");
        String whisperSender = sp.getString("whisperSender", "");
        long whisperAt = sp.getLong("whisperAt", 0);
        String whisperMeta;
        if (!whisperSender.isEmpty() && whisperAt > 0) {
            whisperMeta = whisperSender + " · " + formatRelative(whisperAt) + " · Tap to reply";
        } else {
            whisperMeta = "Tap to open Whisper chat";
        }

        String albumLabel = sp.getString("albumLabel", "Our Album");
        return new Snapshot(
            partnerName,
            dayLabel,
            nextEventLabel,
            statusLine,
            moodLine,
            meta.toString(),
            dailyStatusLine,
            whisperText,
            whisperMeta,
            albumLabel,
            battery,
            charging,
            dndActive,
            ringerMode
        );
    }

    private static String computeIstDayBadge() {
        Calendar start = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
        start.set(2026, Calendar.NOVEMBER, 18, 0, 0, 0);
        start.set(Calendar.MILLISECOND, 0);
        long diffMs = Math.max(0L, System.currentTimeMillis() - start.getTimeInMillis());
        int days = (int) (diffMs / 86_400_000L);
        return "Day " + formatOrdinal(days);
    }

    private static String formatOrdinal(int n) {
        int mod100 = n % 100;
        if (mod100 >= 11 && mod100 <= 13) return n + "th";
        switch (n % 10) {
            case 1: return n + "st";
            case 2: return n + "nd";
            case 3: return n + "rd";
            default: return n + "th";
        }
    }

    private static String formatRelative(long ts) {
        long mins = Math.max(0L, (System.currentTimeMillis() - ts) / 60_000L);
        if (mins < 1) return "just now";
        if (mins < 60) return mins + "m ago";
        long hrs = mins / 60;
        if (hrs < 24) return hrs + "h ago";
        return (hrs / 24) + "d ago";
    }

    private static boolean isPoisonedEntry(JSONObject entry, String myRole, String myDeviceId) {
        if (entry == null) return false;
        String entryDeviceId = optString(entry, "deviceId");
        if (myDeviceId != null && !myDeviceId.isEmpty() && myDeviceId.equals(entryDeviceId)) {
            return true;
        }
        String entryOwner = optString(entry, "ownerRole");
        return myRole != null && !myRole.isEmpty() && myRole.equals(entryOwner);
    }

    private static JSONObject getMapFields(JSONObject parentFields, String key) {
        if (parentFields == null || key == null) return null;
        JSONObject holder = parentFields.optJSONObject(key);
        if (holder == null) return null;
        JSONObject mapValue = holder.optJSONObject("mapValue");
        return mapValue != null ? mapValue.optJSONObject("fields") : null;
    }

    private static String optString(JSONObject fields, String key) {
        JSONObject val = fields.optJSONObject(key);
        return val != null ? val.optString("stringValue", "") : "";
    }

    private static boolean optBool(JSONObject fields, String key) {
        JSONObject val = fields.optJSONObject(key);
        return val != null && val.optBoolean("booleanValue", false);
    }

    private static long optLong(JSONObject fields, String key) {
        JSONObject val = fields.optJSONObject(key);
        if (val == null) return 0L;
        if (val.has("integerValue")) {
            try {
                return Long.parseLong(val.getString("integerValue"));
            } catch (Exception ignored) {
            }
        }
        if (val.has("doubleValue")) {
            return (long) val.optDouble("doubleValue", 0);
        }
        return 0L;
    }

    private static double optDouble(JSONObject fields, String key) {
        JSONObject val = fields.optJSONObject(key);
        if (val == null) return 0.0;
        if (val.has("doubleValue")) return val.optDouble("doubleValue", 0.0);
        if (val.has("integerValue")) {
            try {
                return Double.parseDouble(val.getString("integerValue"));
            } catch (Exception ignored) {
            }
        }
        return 0.0;
    }
}
