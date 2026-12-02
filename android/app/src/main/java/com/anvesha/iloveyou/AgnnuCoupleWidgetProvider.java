package com.anvesha.iloveyou;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.view.View;
import android.widget.RemoteViews;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Agnnu Home Screen App Widget showing latest Album photo, Day badge, Partner status/battery/distance,
 * Mood, and Latest Whisper outside the app.
 */
public class AgnnuCoupleWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH = "com.anvesha.iloveyou.ACTION_WIDGET_REFRESH";
    private static final ExecutorService REFRESH_EXEC = Executors.newSingleThreadExecutor();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null) return;
        for (int widgetId : appWidgetIds) {
            try {
                updateSingleWidget(context, appWidgetManager, widgetId);
            } catch (Throwable ignored) {
            }
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (context == null || intent == null) return;
        if (ACTION_REFRESH.equals(intent.getAction())) {
            final PendingResult pending = goAsync();
            REFRESH_EXEC.execute(() -> {
                try {
                    fetchLatestSignalsForWidget(context.getApplicationContext());
                } catch (Throwable ignored) {
                } finally {
                    try {
                        refreshAll(context.getApplicationContext());
                    } catch (Throwable ignored) {
                    }
                    try {
                        pending.finish();
                    } catch (Throwable ignored) {
                    }
                }
            });
        }
    }

    public static void refreshAll(Context context) {
        if (context == null) return;
        try {
            Context appCtx = context.getApplicationContext();
            AppWidgetManager mgr = AppWidgetManager.getInstance(appCtx);
            if (mgr == null) return;
            ComponentName cn = new ComponentName(appCtx, AgnnuCoupleWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids == null || ids.length == 0) return;
            for (int id : ids) {
                updateSingleWidget(appCtx, mgr, id);
            }
        } catch (Throwable ignored) {
        }
    }

    private static void updateSingleWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        AgnnuWidgetStore.Snapshot snap = AgnnuWidgetStore.read(ctx);
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_agnnu_couple);

        Bitmap albumBmp = AgnnuWidgetStore.readAlbumBitmap(ctx);
        if (albumBmp != null) {
            views.setImageViewBitmap(R.id.widget_album_image, albumBmp);
        } else {
            views.setImageViewResource(R.id.widget_album_image, R.mipmap.ic_launcher);
        }
        views.setTextViewText(R.id.widget_album_label, snap.albumLabel);
        views.setTextViewText(R.id.widget_day_badge, snap.dayLabel);
        views.setTextViewText(R.id.widget_status_text, snap.statusLine);
        views.setTextViewText(R.id.widget_mood_text, snap.moodLine);
        views.setTextViewText(R.id.widget_meta_text, snap.metaLine);
        views.setViewVisibility(R.id.widget_meta_text, snap.metaLine.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_whisper_text, snap.whisperText);
        views.setTextViewText(R.id.widget_whisper_meta, snap.whisperMeta);

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
            ctx,
            100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPi);

        Intent refreshIntent = new Intent(ctx, AgnnuCoupleWidgetProvider.class);
        refreshIntent.setAction(ACTION_REFRESH);
        PendingIntent refreshPi = PendingIntent.getBroadcast(
            ctx,
            101,
            refreshIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPi);

        mgr.updateAppWidget(widgetId, views);
    }

    private static void fetchLatestSignalsForWidget(Context ctx) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = prefs.getString("me", "");
        String partnerId = prefs.getString("partnerId", "anuj".equals(me) ? "anvesha" : "anuj");
        String partnerName = prefs.getString("partnerName", "anvesha".equals(partnerId) ? "Anvesha" : "Anuj");
        if (projectId.isEmpty() || apiKey.isEmpty() || me.isEmpty()) return;

        HttpURLConnection conn = null;
        try {
            String endpoint = String.format(
                Locale.US,
                "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals",
                projectId
            );
            conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("X-Goog-Api-Key", apiKey);
            if (conn.getResponseCode() == 200) {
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
                    AgnnuWidgetStore.updateFromFirestoreFields(ctx, fields, me, partnerId, partnerName);
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }

        AgnnuWidgetStore.refreshLatestAlbumFromFirestore(ctx, projectId, apiKey);
    }
}
