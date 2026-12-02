package com.anvesha.iloveyou;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public class PartnerSyncService extends Service implements LocationListener {

    public static final String PREFS_NAME = "agnnu_bg_sync_prefs";
    private static final String CHANNEL_BG = "agnnu_bg_live_v1";
    private static final String CHANNEL_ALERTS = "agnnu_partner_alerts_v1";
    private static final String CHANNEL_ALARM = "agnnu_partner_alarm_v1";
    private static final int FOREGROUND_NOTIF_ID = 7001;

    private static volatile boolean running = false;

    private ScheduledExecutorService executor;
    private LocationManager locationManager;
    private boolean locationUpdatesActive = false;

    private double lastSentLat = 0;
    private double lastSentLng = 0;
    private long lastSentLocAt = 0;

    private String lastSeenActivityId = null;
    private String lastSeenPingId = null;
    private String lastSeenAlarmId = null;
    private Boolean lastPartnerOnline = null;
    private long lastOnlineNotifyAt = 0;
    private boolean baselineLoaded = false;

    public static boolean isRunning() {
        return running;
    }

    public static void start(Context context) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("enabled", true)) return;
        Intent intent = new Intent(context, PartnerSyncService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context, intent);
            } else {
                context.startService(intent);
            }
        } catch (Exception ignored) {
            // Ignore Android 12+ background start restrictions if invoked off-screen
        }
    }

    public static void stop(Context context) {
        if (context == null) return;
        try {
            context.stopService(new Intent(context, PartnerSyncService.class));
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        createChannels();
        executor = Executors.newSingleThreadScheduledExecutor();
        executor.scheduleWithFixedDelay(this::pollCoupleSignalsSafely, 3, 12, TimeUnit.SECONDS);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        running = true;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("enabled", true)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        boolean hasLocation = hasLocationPermission();
        int fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
        if (hasLocation && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            fgsType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
        }

        Notification ongoing = buildOngoingNotification(prefs);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(this, FOREGROUND_NOTIF_ID, ongoing, fgsType);
            } else {
                startForeground(FOREGROUND_NOTIF_ID, ongoing);
            }
        } catch (Exception e) {
            // Fallback to dataSync-only foreground type if OS denies location FGS
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ServiceCompat.startForeground(
                        this,
                        FOREGROUND_NOTIF_ID,
                        ongoing,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                    );
                } else {
                    startForeground(FOREGROUND_NOTIF_ID, ongoing);
                }
            } catch (Exception ignored) {
                stopSelf();
                return START_NOT_STICKY;
            }
        }

        ensureLocationUpdates(prefs);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        stopLocationUpdates();
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel bg = new NotificationChannel(
            CHANNEL_BG,
            "Live Couple Connection",
            NotificationManager.IMPORTANCE_LOW
        );
        bg.setDescription("Keeps your partner status and real-time location connected");
        bg.setShowBadge(false);
        nm.createNotificationChannel(bg);

        NotificationChannel alerts = new NotificationChannel(
            CHANNEL_ALERTS,
            "Partner Activity & Online Alerts",
            NotificationManager.IMPORTANCE_HIGH
        );
        alerts.setDescription("Notifies when your partner opens the app, comes online, or views something");
        alerts.enableVibration(true);
        nm.createNotificationChannel(alerts);

        NotificationChannel alarm = new NotificationChannel(
            CHANNEL_ALARM,
            "Partner Buzz Alarm",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarm.setDescription("Urgent couple buzz alerts");
        alarm.enableVibration(true);
        nm.createNotificationChannel(alarm);
    }

    private Notification buildOngoingNotification(SharedPreferences prefs) {
        String partnerName = prefs.getString("partnerName", "your partner");
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_BG)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Agnnu · Live sync active")
            .setContentText("Connected with " + partnerName + " in the background")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pi)
            .build();
    }

    private boolean hasLocationPermission() {
        return (
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
        );
    }

    private void ensureLocationUpdates(SharedPreferences prefs) {
        boolean shareLocation = prefs.getBoolean("sharingLocation", true);
        if (!shareLocation || !hasLocationPermission()) {
            stopLocationUpdates();
            return;
        }
        if (locationUpdatesActive) return;

        try {
            if (locationManager == null) {
                locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            }
            if (locationManager == null) return;

            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    20_000L,
                    20f,
                    this,
                    Looper.getMainLooper()
                );
                locationUpdatesActive = true;
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    25_000L,
                    30f,
                    this,
                    Looper.getMainLooper()
                );
                locationUpdatesActive = true;
            }

            Location lastGps = null;
            try {
                lastGps = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                if (lastGps == null) {
                    lastGps = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                }
            } catch (SecurityException ignored) {
            }
            if (lastGps != null) {
                final Location initialLoc = lastGps;
                if (executor != null && !executor.isShutdown()) {
                    executor.execute(() -> pushLocationIfNeeded(initialLoc));
                }
            }
        } catch (SecurityException | IllegalArgumentException ignored) {
        }
    }

    private void stopLocationUpdates() {
        if (locationManager != null && locationUpdatesActive) {
            try {
                locationManager.removeUpdates(this);
            } catch (Exception ignored) {
            }
        }
        locationUpdatesActive = false;
    }

    @Override
    public void onLocationChanged(Location location) {
        if (location == null || executor == null || executor.isShutdown()) return;
        executor.execute(() -> pushLocationIfNeeded(location));
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}

    private void pushLocationIfNeeded(Location loc) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("sharingLocation", true)) return;

        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = prefs.getString("me", "");
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return;

        double lat = Math.round(loc.getLatitude() * 100000.0) / 100000.0;
        double lng = Math.round(loc.getLongitude() * 100000.0) / 100000.0;
        long now = System.currentTimeMillis();

        float[] results = new float[1];
        if (lastSentLocAt > 0) {
            Location.distanceBetween(lastSentLat, lastSentLng, lat, lng, results);
            if (results[0] < 25f && (now - lastSentLocAt) < 30_000L) {
                return;
            }
        }

        lastSentLat = lat;
        lastSentLng = lng;
        lastSentLocAt = now;

        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals?updateMask.fieldPaths=locations.%s&key=%s",
                projectId,
                me,
                apiKey
            );
            JSONObject locFields = new JSONObject();
            locFields.put("lat", new JSONObject().put("doubleValue", lat));
            locFields.put("lng", new JSONObject().put("doubleValue", lng));
            locFields.put("updatedAt", new JSONObject().put("integerValue", String.valueOf(now)));

            JSONObject partnerMap = new JSONObject();
            partnerMap.put("mapValue", new JSONObject().put("fields", locFields));

            JSONObject locationsMap = new JSONObject();
            locationsMap.put("mapValue", new JSONObject().put("fields", new JSONObject().put(me, partnerMap)));

            JSONObject body = new JSONObject();
            body.put("fields", new JSONObject().put("locations", locationsMap));

            HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setDoOutput(true);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            conn.getResponseCode();
            conn.disconnect();
        } catch (Exception ignored) {
        }
    }

    private void pollCoupleSignalsSafely() {
        try {
            pollCoupleSignals();
        } catch (Exception ignored) {
        }
    }

    private void pollCoupleSignals() throws Exception {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("enabled", true)) return;

        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = prefs.getString("me", "");
        String partnerId = prefs.getString("partnerId", "anuj".equals(me) ? "anvesha" : "anuj");
        String partnerName = prefs.getString("partnerName", "anvesha".equals(partnerId) ? "Anvesha" : "Anuj");
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return;

        String endpoint = String.format(
            Locale.US,
            "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals?key=%s",
            projectId,
            apiKey
        );
        HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
        conn.setConnectTimeout(6000);
        conn.setReadTimeout(6000);
        conn.setRequestMethod("GET");
        int code = conn.getResponseCode();
        if (code != 200) {
            conn.disconnect();
            return;
        }

        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
        }
        conn.disconnect();

        JSONObject docJson = new JSONObject(sb.toString());
        JSONObject fields = docJson.optJSONObject("fields");
        if (fields == null) return;

        long now = System.currentTimeMillis();

        // 1. Partner Online Detection
        JSONObject partnerPres = getMapFields(getMapFields(fields, "presence"), partnerId);
        boolean pOnline = false;
        long pLastSeen = 0;
        if (partnerPres != null) {
            pOnline = optBool(partnerPres, "online");
            pLastSeen = optLong(partnerPres, "lastSeenAt");
        }
        boolean isNowOnline = pOnline && (now - pLastSeen) < 90_000L;

        // 2. Partner Activity Detection (opened app, viewed photo/whisper/tab)
        JSONObject lastActivity = getMapFields(fields, "lastActivity");
        String actId = lastActivity != null ? optString(lastActivity, "id") : "";
        String actWho = lastActivity != null ? optString(lastActivity, "who") : "";
        String actLabel = lastActivity != null ? optString(lastActivity, "label") : "";
        long actAt = lastActivity != null ? optLong(lastActivity, "at") : 0;

        // 3. Partner Ping Detection
        JSONObject lastPing = getMapFields(fields, "lastPing");
        String pingId = lastPing != null ? optString(lastPing, "id") : "";
        String pingFrom = lastPing != null ? optString(lastPing, "from") : "";
        String pingKind = lastPing != null ? optString(lastPing, "kind") : "";
        long pingAt = lastPing != null ? optLong(lastPing, "at") : 0;

        // 4. Partner Alarm Detection
        JSONObject activeAlarm = getMapFields(fields, "activeAlarm");
        String alarmId = activeAlarm != null ? optString(activeAlarm, "id") : "";
        String alarmFrom = activeAlarm != null ? optString(activeAlarm, "from") : "";
        String alarmMsg = activeAlarm != null ? optString(activeAlarm, "message") : "";
        long alarmAt = activeAlarm != null ? optLong(activeAlarm, "at") : 0;

        if (!baselineLoaded) {
            baselineLoaded = true;
            lastPartnerOnline = isNowOnline;
            lastSeenActivityId = actId;
            lastSeenPingId = pingId;
            lastSeenAlarmId = alarmId;
            return;
        }

        // Only post native background notifications when the main UI is paused/closed
        boolean uiActive = MainActivity.appInForeground;

        if (!uiActive) {
            if (isNowOnline && !Boolean.TRUE.equals(lastPartnerOnline) && (now - lastOnlineNotifyAt) > 45_000L) {
                lastOnlineNotifyAt = now;
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7100,
                    partnerName + " is online 💚",
                    partnerName + " just opened Agnnu",
                    false
                );
            }

            if (!actId.isEmpty() && !actId.equals(lastSeenActivityId) && !me.equals(actWho) && (now - actAt) < 180_000L) {
                String notifTitle = "opened_app".equals(optString(lastActivity, "kind"))
                    ? partnerName + " turned on Agnnu 💚"
                    : partnerName + " is active 👀";
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7101,
                    notifTitle,
                    partnerName + " " + actLabel,
                    false
                );
            }

            if (!pingId.isEmpty() && !pingId.equals(lastSeenPingId) && !me.equals(pingFrom) && (now - pingAt) < 180_000L) {
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7102,
                    partnerName + " sent love ❤️",
                    pingKind,
                    false
                );
            }

            if (!alarmId.isEmpty() && !alarmId.equals(lastSeenAlarmId) && !me.equals(alarmFrom) && (now - alarmAt) < 180_000L) {
                postPartnerNotification(
                    CHANNEL_ALARM,
                    7103,
                    partnerName + " is buzzing you 🚨",
                    alarmMsg.isEmpty() ? "Check your phone!" : alarmMsg,
                    true
                );
            }
        }

        lastPartnerOnline = isNowOnline;
        if (!actId.isEmpty()) lastSeenActivityId = actId;
        if (!pingId.isEmpty()) lastSeenPingId = pingId;
        if (!alarmId.isEmpty()) lastSeenAlarmId = alarmId;
    }

    private void postPartnerNotification(String channelId, int notifId, String title, String body, boolean urgent) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setPriority(urgent ? NotificationCompat.PRIORITY_MAX : NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pi);

        if (urgent) {
            builder.setCategory(NotificationCompat.CATEGORY_ALARM);
        }

        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
        } catch (SecurityException ignored) {
        }
    }

    private static JSONObject getMapFields(JSONObject parentFields, String key) {
        if (parentFields == null) return null;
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
}
