package com.anvesha.iloveyou;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.Locale;
import java.util.Random;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Large interactive Agnnu Home Screen App Widget displaying latest Album photo, Day badge,
 * Next Special Occasion, Partner live status/battery/ringer/distance, Daily Check-in status,
 * Latest Whisper, and 5 one-tap Quick Action Buttons (Kiss, Miss U, Flirt AI, Snap, Chat).
 */
public class AgnnuCoupleWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH = "com.anvesha.iloveyou.ACTION_WIDGET_REFRESH";
    public static final String ACTION_QUICK_ACTION = "com.anvesha.iloveyou.ACTION_WIDGET_QUICK_ACTION";
    private static final String EXTRA_QUICK_KIND = "quick_kind";
    private static final ExecutorService WIDGET_EXEC = Executors.newSingleThreadExecutor();
    private static final Random RANDOM = new Random();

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
        String action = intent.getAction();
        if (ACTION_REFRESH.equals(action)) {
            final PendingResult pending = goAsync();
            WIDGET_EXEC.execute(() -> {
                try {
                    fetchLatestSignalsForWidget(context.getApplicationContext());
                } catch (Throwable ignored) {
                } finally {
                    try {
                        refreshAll(context.getApplicationContext());
                    } catch (Throwable ignored) {
                    }
                    finishAsyncSafe(pending);
                }
            });
        } else if (ACTION_QUICK_ACTION.equals(action)) {
            final String kind = intent.getStringExtra(EXTRA_QUICK_KIND);
            final PendingResult pending = goAsync();
            WIDGET_EXEC.execute(() -> {
                try {
                    performQuickWidgetAction(context.getApplicationContext(), kind);
                } catch (Throwable ignored) {
                } finally {
                    try {
                        refreshAll(context.getApplicationContext());
                    } catch (Throwable ignored) {
                    }
                    finishAsyncSafe(pending);
                }
            });
        }
    }

    private static void finishAsyncSafe(PendingResult pending) {
        try {
            pending.finish();
        } catch (Throwable ignored) {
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

    private static PendingIntent buildOpenTargetPi(Context ctx, int reqCode, String target) {
        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra("agnnu_widget_target", target);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            ctx,
            reqCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildQuickActionPi(Context ctx, int reqCode, String kind) {
        Intent actIntent = new Intent(ctx, AgnnuCoupleWidgetProvider.class);
        actIntent.setAction(ACTION_QUICK_ACTION);
        actIntent.putExtra(EXTRA_QUICK_KIND, kind);
        return PendingIntent.getBroadcast(
            ctx,
            reqCode,
            actIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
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
        if (snap.nextEventLabel != null && !snap.nextEventLabel.isEmpty()) {
            views.setTextViewText(R.id.widget_next_event_badge, snap.nextEventLabel);
            views.setViewVisibility(R.id.widget_next_event_badge, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_next_event_badge, View.GONE);
        }
        views.setTextViewText(R.id.widget_status_text, snap.statusLine);
        views.setTextViewText(R.id.widget_mood_text, snap.moodLine);
        views.setTextViewText(R.id.widget_meta_text, snap.metaLine);
        views.setViewVisibility(R.id.widget_meta_text, snap.metaLine.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_daily_status_text, snap.dailyStatusLine);
        views.setTextViewText(R.id.widget_whisper_text, snap.whisperText);
        views.setTextViewText(R.id.widget_whisper_meta, snap.whisperMeta);

        // Navigation deep-links
        views.setOnClickPendingIntent(R.id.widget_root, buildOpenTargetPi(ctx, 100, "couple"));
        views.setOnClickPendingIntent(R.id.widget_album_frame, buildOpenTargetPi(ctx, 102, "portrait"));
        views.setOnClickPendingIntent(R.id.widget_whisper_card, buildOpenTargetPi(ctx, 103, "chat"));
        views.setOnClickPendingIntent(R.id.widget_btn_snap, buildOpenTargetPi(ctx, 104, "checkin"));
        views.setOnClickPendingIntent(R.id.widget_btn_chat, buildOpenTargetPi(ctx, 105, "chat"));

        // Direct home-screen background actions
        Intent refreshIntent = new Intent(ctx, AgnnuCoupleWidgetProvider.class);
        refreshIntent.setAction(ACTION_REFRESH);
        PendingIntent refreshPi = PendingIntent.getBroadcast(
            ctx,
            101,
            refreshIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPi);
        views.setOnClickPendingIntent(R.id.widget_btn_kiss, buildQuickActionPi(ctx, 106, "kiss"));
        views.setOnClickPendingIntent(R.id.widget_btn_miss, buildQuickActionPi(ctx, 107, "miss"));
        views.setOnClickPendingIntent(R.id.widget_btn_flirt, buildQuickActionPi(ctx, 108, "flirt"));

        mgr.updateAppWidget(widgetId, views);
    }

    private static void showToast(Context ctx, String msg) {
        new Handler(Looper.getMainLooper()).post(() ->
            Toast.makeText(ctx.getApplicationContext(), msg, Toast.LENGTH_SHORT).show()
        );
    }

    private static void performQuickWidgetAction(Context ctx, String kind) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(ctx, PartnerSyncService.PREFS_NAME);
        String projectId = prefs.getString("projectId", "");
        String apiKey = prefs.getString("apiKey", "");
        String me = prefs.getString("me", "anuj");
        String myName = "anvesha".equals(me) ? "Anvesha" : "Anuj";
        String partnerName = prefs.getString("partnerName", "anvesha".equals(me) ? "Anuj" : "Anvesha");
        if (projectId.isEmpty() || apiKey.isEmpty()) {
            showToast(ctx, "Open Agnnu once to connect sync ❤️");
            return;
        }

        AgnnuWidgetStore.Snapshot snap = AgnnuWidgetStore.read(ctx);
        long now = System.currentTimeMillis();

        try {
            if ("flirt".equals(kind)) {
                String[] deviceLines;
                int istHour = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata")).get(Calendar.HOUR_OF_DAY);
                if (snap.batteryPct > 0 && snap.batteryPct <= 25 && !snap.charging) {
                    deviceLines = new String[] {
                        partnerName + " battery " + snap.batteryPct + "% pe hai, charger laga lo jaan… tum low hui toh mera dil hang ho jayega 😭💘",
                        "Emergency pyaar alert: " + snap.batteryPct + "% battery bachi hai baby, charge pe lagao please 🥺⚡❤️"
                    };
                } else if (snap.dndActive || "silent".equals(snap.ringerMode)) {
                    deviceLines = new String[] {
                        "Phone silent pe rakh ke kahan busy ho jaan? Mera pyaar toh DND bhi bypass kar deta hai 😏🔕💘",
                        "Phone silent hai par dil abhi bhi mere naam pe full volume pe baj raha hoga na cutiee 😘💓"
                    };
                } else if (istHour >= 22 || istHour < 4) {
                    deviceLines = new String[] {
                        "So gayi kya jaan, ya abhi bhi mere baare mein soch ke smile kar rahi ho? 😉🌙❤️",
                        "Itni raat ko neend chura ke baithi ho… sapno mein toh haath pakad lena baby 🌙🥺💋"
                    };
                } else {
                    deviceLines = new String[] {
                        "Kya kar rahi ho baby? Phone chhodo aur thoda sa mujhe yaad kar lo, free mein pyaar mil raha hai 😘💘",
                        "Doctor ne bola hai roz ek baar tumhe miss na karu toh cuteness deficiency ho jaati hai 🥺❤️",
                        "If being dangerously cute were a crime, you'd be serving a life sentence in my heart forever 😏🔥",
                        "Tum google ho kya? Kyunki mere har sawaal ka cute sa jawaab bas tum hi ho yaar 😍✨"
                    };
                }
                String body = deviceLines[RANDOM.nextInt(deviceLines.length)];
                String title = myName + " sent a flirty thought 💘";

                JSONObject pushFields = new JSONObject();
                pushFields.put("id", new JSONObject().put("stringValue", "aipush-" + now));
                pushFields.put("from", new JSONObject().put("stringValue", me));
                pushFields.put("fromName", new JSONObject().put("stringValue", myName));
                pushFields.put("title", new JSONObject().put("stringValue", title));
                pushFields.put("body", new JSONObject().put("stringValue", body));
                pushFields.put("triggerReason", new JSONObject().put("stringValue", "widget_flirt"));
                pushFields.put("at", new JSONObject().put("integerValue", String.valueOf(now)));

                JSONObject rootFields = new JSONObject();
                rootFields.put("lastAiPush", new JSONObject().put("mapValue", new JSONObject().put("fields", pushFields)));
                patchCoupleSignals(ctx, projectId, apiKey, "lastAiPush", rootFields);
                showToast(ctx, "Sent AI Flirt Push 💘 to " + partnerName);
                return;
            }

            String pingLabel = "kiss".equals(kind) ? "Kiss 😘" : "Miss you 🥺";
            JSONObject pingFields = new JSONObject();
            pingFields.put("id", new JSONObject().put("stringValue", "ping-" + now));
            pingFields.put("from", new JSONObject().put("stringValue", me));
            pingFields.put("kind", new JSONObject().put("stringValue", pingLabel));
            pingFields.put("at", new JSONObject().put("integerValue", String.valueOf(now)));

            JSONObject rootFields = new JSONObject();
            rootFields.put("lastPing", new JSONObject().put("mapValue", new JSONObject().put("fields", pingFields)));
            patchCoupleSignals(ctx, projectId, apiKey, "lastPing", rootFields);
            showToast(ctx, "Sent " + pingLabel + " to " + partnerName + "!");
        } catch (Throwable ignored) {
            showToast(ctx, "Saved offline · Try again when online");
        }
    }

    private static void patchCoupleSignals(Context ctx, String projectId, String apiKey, String fieldPath, JSONObject rootFields) throws Exception {
        String endpoint = String.format(
            Locale.US,
            "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/appSettings/coupleSignals?updateMask.fieldPaths=%s",
            projectId,
            fieldPath
        );
        JSONObject body = new JSONObject().put("fields", rootFields);
        HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
        conn.setConnectTimeout(6000);
        conn.setReadTimeout(6000);
        conn.setRequestMethod("POST");
        conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
        AgnnuFirebaseAuthClient.applyAuthHeaders(ctx, conn, apiKey);
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        conn.setDoOutput(true);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
        conn.getResponseCode();
        conn.disconnect();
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
            AgnnuFirebaseAuthClient.applyAuthHeaders(ctx, conn, apiKey);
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
