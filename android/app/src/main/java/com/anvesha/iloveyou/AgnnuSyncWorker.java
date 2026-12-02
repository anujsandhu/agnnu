package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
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
 * Android WorkManager deferred synchronization worker (Phase 11).
 * Executes constraint-gated work only when NetworkType.CONNECTED is satisfied,
 * respecting OS Doze/App Standby restrictions without indefinite polling loops.
 */
public class AgnnuSyncWorker extends Worker {

    private static final String PERIODIC_WORK_NAME = "agnnu_v5_periodic_sync";
    private static final String ONE_TIME_WORK_NAME = "agnnu_v5_queued_flush";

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

            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals",
                projectId
            );
            HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("X-Goog-Api-Key", apiKey);
            int code = conn.getResponseCode();
            if (code == 200) {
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
                    String me = prefs.getString("me", "");
                    String partnerId = prefs.getString("partnerId", "anuj".equals(me) ? "anvesha" : "anuj");
                    String partnerName = prefs.getString("partnerName", "anvesha".equals(partnerId) ? "Anvesha" : "Anuj");
                    AgnnuWidgetStore.updateFromFirestoreFields(ctx, fields, me, partnerId, partnerName);
                    AgnnuWidgetStore.refreshLatestAlbumFromFirestore(ctx, projectId, apiKey);
                    AgnnuCoupleWidgetProvider.refreshAll(ctx);
                }
            }
            conn.disconnect();
            if (code >= 500 || code == 429) {
                return Result.retry();
            }
            return Result.success();
        } catch (Throwable ignored) {
            return Result.retry();
        }
    }
}
