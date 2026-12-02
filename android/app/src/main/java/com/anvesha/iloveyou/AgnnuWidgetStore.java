package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import android.location.Location;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

/**
 * Persistent local snapshot store backing AgnnuCoupleWidgetProvider.
 * Survives offline restarts and updates smoothly from both foreground UI and background sync.
 */
public final class AgnnuWidgetStore {

    private static final String WIDGET_PREFS = "agnnu_widget_snapshot_v1";

    private AgnnuWidgetStore() {}

    public static final class Snapshot {
        public final String partnerName;
        public final String dayLabel;
        public final String statusLine;
        public final String moodLine;
        public final String metaLine;
        public final String whisperText;
        public final String whisperMeta;

        Snapshot(
            String partnerName,
            String dayLabel,
            String statusLine,
            String moodLine,
            String metaLine,
            String whisperText,
            String whisperMeta
        ) {
            this.partnerName = partnerName;
            this.dayLabel = dayLabel;
            this.statusLine = statusLine;
            this.moodLine = moodLine;
            this.metaLine = metaLine;
            this.whisperText = whisperText;
            this.whisperMeta = whisperMeta;
        }
    }

    public static void saveFromForeground(
        Context ctx,
        String partnerName,
        String dayLabel,
        boolean partnerOnline,
        long partnerLastSeenAt,
        int batteryPct,
        String mood,
        String distanceLabel,
        String whisperText,
        String whisperSender,
        long whisperAt
    ) {
        if (ctx == null) return;
        SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit();
        if (partnerName != null && !partnerName.isEmpty()) ed.putString("partnerName", partnerName);
        if (dayLabel != null && !dayLabel.isEmpty()) ed.putString("dayLabel", dayLabel);
        ed.putBoolean("partnerOnline", partnerOnline);
        if (partnerLastSeenAt > 0) ed.putLong("partnerLastSeenAt", partnerLastSeenAt);
        if (batteryPct >= 0) ed.putInt("batteryPct", batteryPct);
        if (mood != null && !mood.isEmpty()) ed.putString("mood", mood);
        if (distanceLabel != null) ed.putString("distanceLabel", distanceLabel);
        if (whisperText != null && !whisperText.isEmpty()) {
            ed.putString("whisperText", whisperText);
            if (whisperSender != null) ed.putString("whisperSender", whisperSender);
            if (whisperAt > 0) ed.putLong("whisperAt", whisperAt);
        }
        ed.putLong("updatedAt", System.currentTimeMillis());
        ed.apply();
    }

    public static void updateFromFirestoreFields(Context ctx, JSONObject fields, String me, String partnerId, String defaultPartnerName) {
        if (ctx == null || fields == null) return;
        long now = System.currentTimeMillis();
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

        // Presence
        JSONObject pPres = getMapFields(getMapFields(fields, "presence"), partnerId);
        boolean pOnline = false;
        long pLastSeen = 0;
        if (pPres != null) {
            pOnline = optBool(pPres, "online");
            pLastSeen = optLong(pPres, "lastSeenAt");
        }
        ed.putBoolean("partnerOnline", pOnline && (now - pLastSeen) < 90_000L);
        if (pLastSeen > 0) ed.putLong("partnerLastSeenAt", pLastSeen);

        // Mood
        JSONObject moods = getMapFields(fields, "moods");
        if (moods != null) {
            String mood = optString(moods, partnerId);
            if (!mood.isEmpty()) ed.putString("mood", mood);
        }

        // Device Battery
        JSONObject dev = getMapFields(getMapFields(fields, "deviceStatus"), partnerId);
        if (dev != null) {
            int pct = (int) optLong(dev, "batteryPct");
            if (pct > 0) ed.putInt("batteryPct", pct);
        }

        // Distance
        JSONObject locs = getMapFields(fields, "locations");
        if (locs != null) {
            JSONObject myLoc = getMapFields(locs, me);
            JSONObject pLoc = getMapFields(locs, partnerId);
            if (myLoc != null && pLoc != null) {
                double lat1 = optDouble(myLoc, "lat");
                double lng1 = optDouble(myLoc, "lng");
                double lat2 = optDouble(pLoc, "lat");
                double lng2 = optDouble(pLoc, "lng");
                if (lat1 != 0 && lng1 != 0 && lat2 != 0 && lng2 != 0) {
                    float[] res = new float[1];
                    Location.distanceBetween(lat1, lng1, lat2, lng2, res);
                    double km = res[0] / 1000.0;
                    String distLabel;
                    if (km < 0.08) distLabel = "Right beside you 🤍";
                    else if (km < 1.0) distLabel = Math.round(km * 1000.0) + " m";
                    else if (km < 10.0) distLabel = String.format(Locale.US, "%.1f km", km);
                    else distLabel = Math.round(km) + " km";
                    ed.putString("distanceLabel", distLabel);
                }
            }
        }

        // Latest Whisper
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

        long now = System.currentTimeMillis();
        boolean online = sp.getBoolean("partnerOnline", false);
        long lastSeen = sp.getLong("partnerLastSeenAt", 0);
        boolean activeNow = online && lastSeen > 0 && (now - lastSeen) < 90_000L;

        String statusLine;
        if (activeNow) {
            statusLine = "🟢 " + partnerName + " · Online";
        } else if (lastSeen > 0) {
            statusLine = partnerName + " · " + formatRelative(lastSeen);
        } else {
            long updatedAt = sp.getLong("updatedAt", 0);
            statusLine = updatedAt > 0 ? "Synced " + formatRelative(updatedAt) : partnerName;
        }

        String mood = sp.getString("mood", "Happy 😊");
        String moodLine = partnerName + " · " + mood;

        int battery = sp.getInt("batteryPct", -1);
        String dist = sp.getString("distanceLabel", "");
        StringBuilder meta = new StringBuilder();
        if (!dist.isEmpty()) meta.append(dist);
        if (battery > 0) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append(battery).append("% 🔋");
        }

        String whisperText = sp.getString("whisperText", "Open Agnnu to send a whisper 💌");
        String whisperSender = sp.getString("whisperSender", "");
        long whisperAt = sp.getLong("whisperAt", 0);
        String whisperMeta;
        if (!whisperSender.isEmpty() && whisperAt > 0) {
            whisperMeta = whisperSender + " · " + formatRelative(whisperAt);
        } else {
            whisperMeta = "Tap to open Agnnu";
        }

        return new Snapshot(partnerName, dayLabel, statusLine, moodLine, meta.toString(), whisperText, whisperMeta);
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
