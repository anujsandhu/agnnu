package com.anvesha.iloveyou;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/**
 * Android WorkManager deferred synchronization & release-update notifier (Phase 11).
 * Executes constraint-gated work only when NetworkType.CONNECTED is satisfied,
 * respecting OS Doze/App Standby restrictions without indefinite polling loops.
 */
public class AgnnuSyncWorker extends Worker {

    private static final String PERIODIC_WORK_NAME = "agnnu_v5_periodic_sync";
    private static final String ONE_TIME_WORK_NAME = "agnnu_v5_queued_flush";
    private static final String CHANNEL_UPDATES = "agnnu_app_updates_v2";
    private static final String UPDATE_PREFS = "agnnu_update_notify_prefs";
    private static final int UPDATE_NOTIF_ID = 7201;

    public AgnnuSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void schedulePeriodicSync(Context context) {
        if (context == null) return;
        try {
            Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(AgnnuSyncWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();
            WorkManager.getInstance(context.getApplicationContext()).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                req
            );
        } catch (Throwable ignored) {
        }
    }

    public static void enqueueImmediateWhenConnected(Context context) {
        if (context == null) return;
        try {
            Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(AgnnuSyncWorker.class)
                .setConstraints(constraints)
                .build();
            WorkManager.getInstance(context.getApplicationContext()).enqueueUniqueWork(
                ONE_TIME_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                req
            );
        } catch (Throwable ignored) {
        }
    }

    public static int compareSemver(String a, String b) {
        String[] pa = (a == null ? "0.0.0" : a).replaceFirst("^[vV]", "").split("\\.");
        String[] pb = (b == null ? "0.0.0" : b).replaceFirst("^[vV]", "").split("\\.");
        int len = Math.max(Math.max(pa.length, pb.length), 3);
        for (int i = 0; i < len; i++) {
            int va = 0;
            int vb = 0;
            try { if (i < pa.length) va = Integer.parseInt(pa[i].replaceAll("[^0-9]", "")); } catch (Exception ignored) {}
            try { if (i < pb.length) vb = Integer.parseInt(pb[i].replaceAll("[^0-9]", "")); } catch (Exception ignored) {}
            if (va > vb) return 1;
            if (va < vb) return -1;
        }
        return 0;
    }

    public static void checkAppReleaseAndNotify(Context ctx, String projectId, String apiKey) {
        if (ctx == null || projectId == null || projectId.isEmpty() || apiKey == null || apiKey.isEmpty()) return;
        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/appRelease",
                projectId
            );
            HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);
            conn.setRequestMethod("GET");
            AgnnuFirebaseAuthClient.applyAuthHeaders(ctx, conn, apiKey);
            int code = conn.getResponseCode();
            if (code != 200) {
                conn.disconnect();
                return;
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
            conn.disconnect();

            JSONObject docJson = new JSONObject(sb.toString());
            JSONObject fields = docJson.optJSONObject("fields");
            if (fields == null) return;

            String remoteVersion = fields.has("version") ? fields.getJSONObject("version").optString("stringValue", "") : "";
            long remoteBuild = 0L;
            if (fields.has("build")) {
                JSONObject bObj = fields.getJSONObject("build");
                if (bObj.has("integerValue")) {
                    try { remoteBuild = Long.parseLong(bObj.getString("integerValue")); } catch (Exception ignored) {}
                } else if (bObj.has("doubleValue")) {
                    remoteBuild = (long) bObj.optDouble("doubleValue", 0);
                }
            }
            String notes = fields.has("notes") ? fields.getJSONObject("notes").optString("stringValue", "") : "";

            PackageInfo pkgInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long installedBuild = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pkgInfo.getLongVersionCode()
                : pkgInfo.versionCode;
            String installedVersion = pkgInfo.versionName != null ? pkgInfo.versionName : "0.0.0";

            boolean isNewer = (remoteBuild > installedBuild)
                || (!remoteVersion.isEmpty() && compareSemver(remoteVersion, installedVersion) > 0);
            if (!isNewer) return;

            SharedPreferences upPrefs = AgnnuSecurePrefs.open(ctx, UPDATE_PREFS);
            long lastNotifiedBuild = upPrefs.getLong("last_notified_build", 0L);
            String lastNotifiedVer = upPrefs.getString("last_notified_ver", "");
            if ((remoteBuild > 0 && lastNotifiedBuild >= remoteBuild)
                || (!remoteVersion.isEmpty() && remoteVersion.equals(lastNotifiedVer) && remoteBuild <= lastNotifiedBuild)) {
                return;
            }

            if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationManager nm = ctx.getSystemService(NotificationManager.class);
                if (nm != null) {
                    NotificationChannel ch = new NotificationChannel(
                        CHANNEL_UPDATES,
                        "App Updates",
                        NotificationManager.IMPORTANCE_HIGH
                    );
                    ch.setDescription("Alerts when a new version of Agnnu is available on Google Play");
                    ch.setSound(AgnnuNotificationSound.uri(ctx), AgnnuNotificationSound.attributes());
                    nm.createNotificationChannel(ch);
                }
            }

            Intent playIntent = new Intent(
                Intent.ACTION_VIEW,
                Uri.parse("market://details?id=" + ctx.getPackageName())
            );
            playIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (playIntent.resolveActivity(ctx.getPackageManager()) == null) {
                playIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + ctx.getPackageName())
                );
                playIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            PendingIntent pi = PendingIntent.getActivity(
                ctx,
                UPDATE_NOTIF_ID,
                playIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            String versionLabel = remoteVersion.isEmpty() ? ("Build " + remoteBuild) : ("v" + remoteVersion);
            String body = notes.isEmpty()
                ? ("Agnnu " + versionLabel + " is now on Google Play — tap to update.")
                : (versionLabel + " · " + notes);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_UPDATES)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("New Agnnu update available ✨")
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pi);

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setSound(AgnnuNotificationSound.uri(ctx));
            }
            NotificationManagerCompat.from(ctx).notify(UPDATE_NOTIF_ID, builder.build());
            upPrefs.edit()
                .putLong("last_notified_build", remoteBuild)
                .putString("last_notified_ver", remoteVersion)
                .apply();
        } catch (Throwable ignored) {
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            Context ctx = getApplicationContext();
            SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
            if (!prefs.getBoolean("enabled", true)) {
                return Result.success();
            }
            String projectId = prefs.getString("projectId", "");
            String apiKey = prefs.getString("apiKey", "");
            if (projectId.isEmpty() || apiKey.isEmpty()) {
                return Result.success();
            }

            // Ensure foreground service stays alive if OS stopped it, and directly push battery/status + location even through Doze
            if (!PartnerSyncService.isRunning()) {
                PartnerSyncService.start(ctx);
            }
            PartnerSyncService.pushDeviceStatusSnapshot(ctx, "on");
            PartnerSyncService.pushLocationSnapshot(ctx, AppPermissionsPlugin.readBestLastLocation(ctx));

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
                AgnnuFirebaseAuthClient.applyAuthHeaders(ctx, conn, apiKey, attempt > 0);
                code = conn.getResponseCode();
                if (code != 401 && code != 403) break;
                conn.disconnect();
            }
            if (code == 200 && conn != null) {
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line);
                    }
                }
                JSONObject docJson = new JSONObject(sb.toString());
                JSONObject fields = docJson.optJSONObject("fields");
                if (fields != null) {
                    String me = PartnerSyncService.resolveEffectiveMe(prefs);
                    String partnerId = ("anuj".equals(me) || "anvesha".equals(me))
                        ? ("anuj".equals(me) ? "anvesha" : "anuj")
                        : prefs.getString("partnerId", "anvesha");
                    String defaultPartnerName = "anvesha".equals(partnerId) ? "Anvesha" : "Anuj";
                    String partnerName = prefs.getString("partnerName", defaultPartnerName);
                    AgnnuWidgetStore.updateFromFirestoreFields(ctx, fields, me, partnerId, partnerName);
                    AgnnuWidgetStore.refreshLatestAlbumFromFirestore(ctx, projectId, apiKey);
                    AgnnuCoupleWidgetProvider.refreshAll(ctx);
                }
            }
            if (conn != null) conn.disconnect();
            checkAppReleaseAndNotify(ctx, projectId, apiKey);
            if (code >= 500 || code == 429) {
                return Result.retry();
            }
            return Result.success();
        } catch (Throwable ignored) {
            return Result.retry();
        }
    }
}
