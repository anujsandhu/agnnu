package com.anvesha.iloveyou;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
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
import org.json.JSONArray;
import org.json.JSONObject;

public class PartnerSyncService extends Service implements LocationListener {

    public static final String PREFS_NAME = "agnnu_bg_sync_prefs";
    private static final String CHANNEL_BG = "agnnu_bg_live_v1";
    private static final String CHANNEL_ALERTS = "agnnu_partner_alerts_v2";
    private static final String CHANNEL_TYPING = "agnnu_partner_typing_v1";
    private static final String CHANNEL_ALARM = "agnnu_partner_alarm_v1";
    private static final int FOREGROUND_NOTIF_ID = 7001;
    private static final int TYPING_NOTIF_ID = 7105;

    private static volatile boolean running = false;

    private ScheduledExecutorService executor;
    private LocationManager locationManager;
    private boolean locationUpdatesActive = false;

    private double lastSentLat = 0;
    private double lastSentLng = 0;
    private long lastSentLocAt = 0;

    private String lastSeenActivityId = null;
    private String lastSeenWhisperId = null;
    private String lastSeenAlarmId = null;
    private String lastSeenAiPushId = null;
    private long lastSeenTypingAt = 0;
    private long lastTypingNotifyAt = 0;
    private long lastWidgetAlbumFetchAt = 0;
    private long lastReleaseCheckAt = 0;
    private boolean baselineLoaded = false;

    private String lastStatusFingerprint = "";
    private long lastStatusSentAt = 0;
    private int consecutivePollFailures = 0;
    private String activeMe = "";
    private BroadcastReceiver deviceStateReceiver = null;

    public static boolean isRunning() {
        return running;
    }

    public static String resolveEffectiveMe(SharedPreferences prefs) {
        if (prefs == null) return "";
        String ownerRole = prefs.getString("ownerRole", "");
        if ("anuj".equals(ownerRole) || "anvesha".equals(ownerRole)) {
            return ownerRole;
        }
        return prefs.getString("me", "");
    }

    public static void start(Context context) {
        start(context, false);
    }

    public static void start(Context context, boolean identityChanged) {
        if (context == null) return;
        try {
            SharedPreferences prefs = AgnnuSecurePrefs.open(context, PREFS_NAME);
            if (!prefs.getBoolean("enabled", true)) return;
            Intent intent = new Intent(context, PartnerSyncService.class);
            if (identityChanged) {
                intent.putExtra("identityChanged", true);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context, intent);
            } else {
                context.startService(intent);
            }
        } catch (Throwable ignored) {
            // Ignore Android 12+ background start or Keystore restrictions if invoked off-screen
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
        scheduleNextPoll(2);
        registerDeviceStateReceiver();
    }

    private void scheduleNextPoll(long delaySeconds) {
        if (executor == null || executor.isShutdown()) return;
        try {
            executor.schedule(() -> {
                pollCoupleSignalsSafely();
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                boolean interactive = pm == null || pm.isInteractive();
                long baseDelay = interactive ? 15L : 45L;
                int shift = Math.min(3, Math.max(0, consecutivePollFailures));
                long nextDelay = Math.min(180L, baseDelay << shift);
                scheduleNextPoll(nextDelay);
            }, delaySeconds, TimeUnit.SECONDS);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        running = true;
        SharedPreferences prefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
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

        String resolvedMe = resolveEffectiveMe(prefs);
        boolean identityChanged = (intent != null && intent.getBooleanExtra("identityChanged", false))
            || (!resolvedMe.isEmpty() && !resolvedMe.equals(activeMe));
        if (identityChanged && !resolvedMe.isEmpty()) {
            activeMe = resolvedMe;
            lastSentLat = 0;
            lastSentLng = 0;
            lastSentLocAt = 0;
            lastStatusFingerprint = "";
            lastStatusSentAt = 0;
            baselineLoaded = false;
            AgnnuWidgetStore.clearDistanceOnIdentityChange(this);
            if (executor != null && !executor.isShutdown()) {
                executor.execute(() -> {
                    pushDeviceStatusIfChanged(true, "on");
                    SharedPreferences latestPrefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
                    if (latestPrefs.getBoolean("sharingLocation", true) && hasLocationPermission()) {
                        Location best = AppPermissionsPlugin.readBestLastLocation(this);
                        if (best != null) {
                            pushLocationIfNeeded(best);
                        }
                    }
                    pollCoupleSignalsSafely();
                });
            }
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        try {
            AgnnuSyncWorker.schedulePeriodicSync(getApplicationContext());
            AgnnuSyncWorker.enqueueImmediateWhenConnected(getApplicationContext());
        } catch (Throwable ignored) {
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        unregisterDeviceStateReceiver();
        stopLocationUpdates();
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
        super.onDestroy();
    }

    private void registerDeviceStateReceiver() {
        if (deviceStateReceiver != null) return;
        deviceStateReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (executor == null || executor.isShutdown()) return;
                String action = intent != null ? intent.getAction() : "";
                boolean isShutdown = Intent.ACTION_SHUTDOWN.equals(action);
                executor.execute(() -> pushDeviceStatusIfChanged(true, isShutdown ? "shutdown" : "on"));
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(AudioManager.RINGER_MODE_CHANGED_ACTION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            filter.addAction(NotificationManager.ACTION_INTERRUPTION_FILTER_CHANGED);
        }
        filter.addAction(Intent.ACTION_AIRPLANE_MODE_CHANGED);
        filter.addAction(Intent.ACTION_POWER_CONNECTED);
        filter.addAction(Intent.ACTION_POWER_DISCONNECTED);
        filter.addAction(Intent.ACTION_BATTERY_CHANGED);
        filter.addAction(Intent.ACTION_SHUTDOWN);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(deviceStateReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(deviceStateReceiver, filter);
            }
        } catch (Exception ignored) {
        }
    }

    private void unregisterDeviceStateReceiver() {
        if (deviceStateReceiver == null) return;
        try {
            unregisterReceiver(deviceStateReceiver);
        } catch (Exception ignored) {
        }
        deviceStateReceiver = null;
    }

    public static boolean pushDeviceStatusSnapshot(Context ctx, String powerState) {
        if (ctx == null) return false;
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PREFS_NAME);
        if (!prefs.getBoolean("enabled", true)) return false;
        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = resolveEffectiveMe(prefs);
        String deviceId = prefs.getString("deviceId", "");
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return false;

        JSObject st = AppPermissionsPlugin.readLocalDeviceStatus(ctx, powerState);
        String ringer = st.optString("ringerMode", "normal");
        boolean dnd = st.optBoolean("dndActive", false);
        boolean airplane = st.optBoolean("airplaneMode", false);
        int battery = st.has("batteryPct") ? st.optInt("batteryPct", -1) : -1;
        String batteryHealth = st.optString("batteryHealth", "good");
        boolean charging = st.optBoolean("charging", false);
        String chargeSource = st.optString("chargeSource", "none");
        String network = st.optString("network", "offline");
        String pwr = st.optString("powerState", "on");
        long now = System.currentTimeMillis();

        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals?updateMask.fieldPaths=deviceStatus.%s",
                projectId,
                me
            );

            JSONObject statusFields = new JSONObject();
            statusFields.put("ringerMode", new JSONObject().put("stringValue", ringer));
            statusFields.put("dndActive", new JSONObject().put("booleanValue", dnd));
            statusFields.put("airplaneMode", new JSONObject().put("booleanValue", airplane));
            statusFields.put("batteryHealth", new JSONObject().put("stringValue", batteryHealth));
            statusFields.put("charging", new JSONObject().put("booleanValue", charging));
            statusFields.put("chargeSource", new JSONObject().put("stringValue", chargeSource));
            statusFields.put("network", new JSONObject().put("stringValue", network));
            statusFields.put("powerState", new JSONObject().put("stringValue", pwr));
            statusFields.put("platform", new JSONObject().put("stringValue", "Android"));
            statusFields.put("ownerRole", new JSONObject().put("stringValue", me));
            if (!deviceId.isEmpty()) {
                statusFields.put("deviceId", new JSONObject().put("stringValue", deviceId));
            }
            statusFields.put("updatedAt", new JSONObject().put("integerValue", String.valueOf(now)));
            if (battery >= 0) {
                statusFields.put("batteryPct", new JSONObject().put("integerValue", String.valueOf(battery)));
            }

            JSONObject partnerMap = new JSONObject();
            partnerMap.put("mapValue", new JSONObject().put("fields", statusFields));

            JSONObject deviceStatusMap = new JSONObject();
            deviceStatusMap.put("mapValue", new JSONObject().put("fields", new JSONObject().put(me, partnerMap)));

            JSONObject body = new JSONObject();
            body.put("fields", new JSONObject().put("deviceStatus", deviceStatusMap));

            int code = sendFirestorePatchWithAuthRetry(ctx, endpoint, apiKey, body.toString(), 4500);
            return code >= 200 && code < 300;
        } catch (Exception ignored) {
            return false;
        }
    }

    static int sendFirestorePatchWithAuthRetry(
        Context ctx,
        String endpoint,
        String apiKey,
        String payload,
        int timeoutMs
    ) throws Exception {
        for (int attempt = 0; attempt < 2; attempt++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
            AgnnuFirebaseAuthClient.applyAuthHeaders(ctx, conn, apiKey, attempt > 0);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setDoOutput(true);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload.getBytes(StandardCharsets.UTF_8));
            }
            int code = conn.getResponseCode();
            conn.disconnect();
            if (code != 401 && code != 403) {
                return code;
            }
        }
        return 401;
    }

    private void pushDeviceStatusIfChanged(boolean force, String powerState) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
        if (!prefs.getBoolean("enabled", true)) return;
        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = resolveEffectiveMe(prefs);
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return;

        JSObject st = AppPermissionsPlugin.readLocalDeviceStatus(this, powerState);
        String ringer = st.optString("ringerMode", "normal");
        boolean dnd = st.optBoolean("dndActive", false);
        boolean airplane = st.optBoolean("airplaneMode", false);
        int battery = st.has("batteryPct") ? st.optInt("batteryPct", -1) : -1;
        String batteryHealth = st.optString("batteryHealth", "good");
        boolean charging = st.optBoolean("charging", false);
        String network = st.optString("network", "offline");
        String pwr = st.optString("powerState", "on");

        long now = System.currentTimeMillis();
        String fingerprint = ringer + "|" + dnd + "|" + airplane + "|" + batteryHealth + "|" + charging + "|" + network + "|" + pwr + "|" + battery;
        boolean chargingTransition = lastStatusFingerprint.contains("|true|") != charging;
        if (!force && !chargingTransition && fingerprint.equals(lastStatusFingerprint) && (now - lastStatusSentAt) < 45_000L) {
            return;
        }
        if (!force && !chargingTransition && (now - lastStatusSentAt) < 8_000L && lastStatusSentAt > 0) {
            return;
        }

        if (pushDeviceStatusSnapshot(this, powerState)) {
            lastStatusFingerprint = fingerprint;
            lastStatusSentAt = now;
        }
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
            "Messages & Photos",
            NotificationManager.IMPORTANCE_HIGH
        );
        alerts.setDescription("Simple alerts when your partner sends a message or photo");
        alerts.enableVibration(true);
        alerts.setSound(AgnnuNotificationSound.uri(this), AgnnuNotificationSound.attributes());
        nm.createNotificationChannel(alerts);

        NotificationChannel typing = new NotificationChannel(
            CHANNEL_TYPING,
            "Live Typing Status",
            NotificationManager.IMPORTANCE_LOW
        );
        typing.setDescription("Quiet status while your partner is typing");
        typing.enableVibration(false);
        typing.setSound(null, null);
        typing.setShowBadge(false);
        nm.createNotificationChannel(typing);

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
        openIntent.putExtra("agnnu_notification_target", "connection");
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

            String[] providers = new String[] {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? LocationManager.FUSED_PROVIDER : null,
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER
            };
            for (String provider : providers) {
                if (provider == null) continue;
                try {
                    if (locationManager.isProviderEnabled(provider)) {
                        locationManager.requestLocationUpdates(
                            provider,
                            20_000L,
                            20f,
                            this,
                            Looper.getMainLooper()
                        );
                        locationUpdatesActive = true;
                    }
                } catch (Exception ignored) {
                }
            }

            Location lastBest = AppPermissionsPlugin.readBestLastLocation(this);
            if (lastBest != null && executor != null && !executor.isShutdown()) {
                final Location initialLoc = lastBest;
                executor.execute(() -> pushLocationIfNeeded(initialLoc));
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

    public static boolean pushLocationSnapshot(Context ctx, Location loc) {
        if (ctx == null || loc == null) return false;
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PREFS_NAME);
        if (!prefs.getBoolean("enabled", true) || !prefs.getBoolean("sharingLocation", true)) return false;

        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = resolveEffectiveMe(prefs);
        String deviceId = prefs.getString("deviceId", "");
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return false;

        double lat = Math.round(loc.getLatitude() * 100000.0) / 100000.0;
        double lng = Math.round(loc.getLongitude() * 100000.0) / 100000.0;
        long now = System.currentTimeMillis();
        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals?updateMask.fieldPaths=locations.%s",
                projectId,
                me
            );
            JSONObject locFields = new JSONObject();
            locFields.put("lat", new JSONObject().put("doubleValue", lat));
            locFields.put("lng", new JSONObject().put("doubleValue", lng));
            locFields.put("updatedAt", new JSONObject().put("integerValue", String.valueOf(now)));
            locFields.put("ownerRole", new JSONObject().put("stringValue", me));
            if (!deviceId.isEmpty()) {
                locFields.put("deviceId", new JSONObject().put("stringValue", deviceId));
            }

            JSONObject partnerMap = new JSONObject();
            partnerMap.put("mapValue", new JSONObject().put("fields", locFields));

            JSONObject locationsMap = new JSONObject();
            locationsMap.put("mapValue", new JSONObject().put("fields", new JSONObject().put(me, partnerMap)));

            JSONObject body = new JSONObject();
            body.put("fields", new JSONObject().put("locations", locationsMap));

            int code = sendFirestorePatchWithAuthRetry(ctx, endpoint, apiKey, body.toString(), 6000);
            return code >= 200 && code < 300;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void pushLocationIfNeeded(Location loc) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
        if (!prefs.getBoolean("sharingLocation", true)) return;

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

        if (pushLocationSnapshot(this, loc)) {
            lastSentLat = lat;
            lastSentLng = lng;
            lastSentLocAt = now;
        }
    }

    private void pollCoupleSignalsSafely() {
        try {
            SharedPreferences prefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
            ensureLocationUpdates(prefs);
            if (prefs.getBoolean("sharingLocation", true) && hasLocationPermission()) {
                long now = System.currentTimeMillis();
                if (lastSentLocAt == 0 || (now - lastSentLocAt) >= 60_000L) {
                    Location latest = AppPermissionsPlugin.readBestLastLocation(this);
                    if (latest != null) {
                        pushLocationIfNeeded(latest);
                    }
                }
            }
            pushDeviceStatusIfChanged(false, "on");
            pollCoupleSignals();
            consecutivePollFailures = 0;
        } catch (Throwable ignored) {
            consecutivePollFailures = Math.min(6, consecutivePollFailures + 1);
        }
    }

    private void pollCoupleSignals() throws Exception {
        SharedPreferences prefs = AgnnuSecurePrefs.open(this, PREFS_NAME);
        if (!prefs.getBoolean("enabled", true)) return;

        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = resolveEffectiveMe(prefs);
        String partnerId = ("anuj".equals(me) || "anvesha".equals(me))
            ? ("anuj".equals(me) ? "anvesha" : "anuj")
            : prefs.getString("partnerId", "anvesha");
        String defaultPartnerName = "anvesha".equals(partnerId) ? "Anvesha" : "Anuj";
        String storedPartnerName = prefs.getString("partnerName", defaultPartnerName);
        String partnerName = storedPartnerName.isEmpty() ? defaultPartnerName : storedPartnerName;
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return;

        String endpoint = String.format(
            Locale.US,
            "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals",
            projectId
        );
        HttpURLConnection conn = null;
        int code = 0;
        for (int attempt = 0; attempt < 2; attempt++) {
            conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("GET");
            AgnnuFirebaseAuthClient.applyAuthHeaders(this, conn, apiKey, attempt > 0);
            code = conn.getResponseCode();
            if (code != 401 && code != 403) break;
            conn.disconnect();
        }
        if (code != 200 || conn == null) {
            if (conn != null) conn.disconnect();
            consecutivePollFailures = Math.min(6, consecutivePollFailures + 1);
            return;
        }
        consecutivePollFailures = 0;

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
        if (now - lastWidgetAlbumFetchAt > 120_000L) {
            lastWidgetAlbumFetchAt = now;
            AgnnuWidgetStore.refreshLatestAlbumFromFirestore(this, projectId, apiKey);
        }
        if (now - lastReleaseCheckAt > 180_000L) {
            lastReleaseCheckAt = now;
            AgnnuSyncWorker.checkAppReleaseAndNotify(this, projectId, apiKey);
        }
        AgnnuWidgetStore.updateFromFirestoreFields(this, fields, me, partnerId, partnerName);
        AgnnuCoupleWidgetProvider.refreshAll(this);

        // 1. Partner Typing Detection (simple silent notification while typing)
        JSONObject partnerTyping = getMapFields(getMapFields(fields, "typing"), partnerId);
        long typingAt = partnerTyping != null ? optLong(partnerTyping, "at") : 0;
        boolean typingFresh = typingAt > 0 && (now - typingAt) < 12_000L && optBool(partnerTyping, "active");

        // 2. Partner Activity Detection (only notify when a photo is sent)
        JSONObject lastActivity = getMapFields(fields, "lastActivity");
        String actId = lastActivity != null ? optString(lastActivity, "id") : "";
        String actKind = lastActivity != null ? optString(lastActivity, "kind") : "";
        String actWho = lastActivity != null ? optString(lastActivity, "who") : "";
        String actLabel = lastActivity != null ? optString(lastActivity, "label") : "";
        long actAt = lastActivity != null ? optLong(lastActivity, "at") : 0;

        // 3. Partner Alarm Detection
        JSONObject activeAlarm = getMapFields(fields, "activeAlarm");
        String alarmId = activeAlarm != null ? optString(activeAlarm, "id") : "";
        String alarmFrom = activeAlarm != null ? optString(activeAlarm, "from") : "";
        String alarmMsg = activeAlarm != null ? optString(activeAlarm, "message") : "";
        long alarmAt = activeAlarm != null ? optLong(activeAlarm, "at") : 0;

        // 4. Partner Whisper / Message Detection
        JSONObject secretWhisper = getMapFields(fields, "secretWhisper");
        String whisperId = secretWhisper != null ? optString(secretWhisper, "id") : "";
        String whisperFrom = secretWhisper != null ? optString(secretWhisper, "from") : "";
        String whisperText = secretWhisper != null ? optString(secretWhisper, "text") : "";
        JSONObject attachmentField = secretWhisper != null ? secretWhisper.optJSONObject("attachmentUrls") : null;
        JSONObject attachmentArray = attachmentField != null ? attachmentField.optJSONObject("arrayValue") : null;
        JSONArray whisperPhotos = attachmentArray != null ? attachmentArray.optJSONArray("values") : null;
        boolean hasWhisperPhoto = whisperPhotos != null && whisperPhotos.length() > 0;
        long whisperAt = secretWhisper != null
            ? Math.max(optLong(secretWhisper, "at"), optLong(secretWhisper, "createdAt"))
            : 0;

        // 5. Device-Aware AI Flirty / Hinglish Push Detection
        JSONObject lastAiPush = getMapFields(fields, "lastAiPush");
        String aiPushId = lastAiPush != null ? optString(lastAiPush, "id") : "";
        String aiPushFrom = lastAiPush != null ? optString(lastAiPush, "from") : "";
        String aiPushFromName = lastAiPush != null ? optString(lastAiPush, "fromName") : "";
        String aiPushTitle = lastAiPush != null ? optString(lastAiPush, "title") : "";
        String aiPushBody = lastAiPush != null ? optString(lastAiPush, "body") : "";
        long aiPushAt = lastAiPush != null ? optLong(lastAiPush, "at") : 0;

        if (!baselineLoaded) {
            baselineLoaded = true;
            lastSeenTypingAt = typingAt;
            lastSeenActivityId = actId;
            lastSeenWhisperId = whisperId;
            lastSeenAlarmId = alarmId;
            lastSeenAiPushId = aiPushId;
            return;
        }

        // Only post native background notifications when the main UI is paused/closed
        boolean uiActive = MainActivity.appInForeground;

        if (!uiActive) {
            if (typingFresh) {
                if (typingAt != lastSeenTypingAt && (now - lastTypingNotifyAt) > 10_000L) {
                    lastTypingNotifyAt = now;
                    postPartnerNotification(
                        CHANNEL_TYPING,
                        TYPING_NOTIF_ID,
                        partnerName + " is typing…",
                        "Writing a message for you",
                        false, destinationForTyping(optString(partnerTyping, "target")), ""
                    );
                }
            } else {
                try {
                    NotificationManagerCompat.from(this).cancel(TYPING_NOTIF_ID);
                } catch (Exception ignored) {
                }
            }

            if (!actId.isEmpty()
                && "sent_photo".equals(actKind)
                && !actId.equals(lastSeenActivityId)
                && !me.equals(actWho)
                && (now - actAt) < 180_000L) {
                JSONObject destination = getMapFields(lastActivity, "destination");
                boolean hasDestination = destination != null && actId.equals(optString(destination, "activityId"));
                String legacySlot = actLabel.startsWith("Morning photo") ? "morning"
                    : actLabel.startsWith("Evening photo") ? "evening" : "";
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7101,
                    partnerName + " sent a photo 📸",
                    actLabel.isEmpty() ? "Tap to view" : actLabel,
                    false,
                    hasDestination ? optString(destination, "target") : legacySlot.isEmpty() ? "album" : "checkin",
                    hasDestination ? optString(destination, "itemId") : "",
                    hasDestination ? optString(destination, "slot") : legacySlot,
                    hasDestination ? optString(destination, "dateKey") : ""
                );
            }

            if (!alarmId.isEmpty() && !alarmId.equals(lastSeenAlarmId) && !me.equals(alarmFrom) && (now - alarmAt) < 180_000L) {
                postPartnerNotification(
                    CHANNEL_ALARM,
                    7103,
                    partnerName + " is buzzing you 🚨",
                    alarmMsg.isEmpty() ? "Check your phone!" : alarmMsg,
                    true, "signal", alarmId
                );
            }

            if (!whisperId.isEmpty()
                && !"w-default".equals(whisperId)
                && !whisperId.equals(lastSeenWhisperId)
                && !me.equals(whisperFrom)
                && (!whisperText.isEmpty() || hasWhisperPhoto)
                && (now - whisperAt) < 180_000L) {
                try {
                    NotificationManagerCompat.from(this).cancel(TYPING_NOTIF_ID);
                } catch (Exception ignored) {
                }
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7104,
                    partnerName + " sent a message",
                    whisperText.isEmpty() ? "📷 Photo" : whisperText,
                    false, "chat", whisperId
                );
            }

            if (!aiPushId.isEmpty()
                && !aiPushId.equals(lastSeenAiPushId)
                && !me.equals(aiPushFrom)
                && !aiPushBody.isEmpty()
                && (now - aiPushAt) < 240_000L) {
                String fromLabel = aiPushFromName.isEmpty() ? partnerName : aiPushFromName;
                String notifTitle = aiPushTitle.isEmpty() ? (fromLabel + " 💘") : aiPushTitle;
                postPartnerNotification(
                    CHANNEL_ALERTS,
                    7106,
                    notifTitle,
                    aiPushBody,
                    false, "weather_care".equals(optString(lastAiPush, "triggerReason")) ? "checkin" : "connection", ""
                );
            }
        }

        lastSeenTypingAt = typingAt;
        if (!actId.isEmpty()) lastSeenActivityId = actId;
        if (!whisperId.isEmpty()) lastSeenWhisperId = whisperId;
        if (!alarmId.isEmpty()) lastSeenAlarmId = alarmId;
        if (!aiPushId.isEmpty()) lastSeenAiPushId = aiPushId;
    }

    private static String destinationForTyping(String context) {
        switch (context) {
            case "daily": return "checkin";
            case "alarm": return "signal";
            case "question": return "reflection";
            case "note":
            case "love-note": return "letters";
            case "bucket": return "plans";
            default: return "chat";
        }
    }

    private void postPartnerNotification(String channelId, int notifId, String title, String body,
                                         boolean urgent, String target, String itemId) {
        postPartnerNotification(channelId, notifId, title, body, urgent, target, itemId, "", "");
    }

    private void postPartnerNotification(String channelId, int notifId, String title, String body,
                                         boolean urgent, String target, String itemId, String slot, String dateKey) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.putExtra("agnnu_notification_target", target);
        openIntent.putExtra("agnnu_notification_item", itemId);
        openIntent.putExtra("agnnu_notification_slot", slot);
        openIntent.putExtra("agnnu_notification_date", dateKey);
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
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(urgent ? NotificationCompat.PRIORITY_MAX : NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pi);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O && CHANNEL_ALERTS.equals(channelId)) {
            builder.setSound(AgnnuNotificationSound.uri(this));
        }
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
