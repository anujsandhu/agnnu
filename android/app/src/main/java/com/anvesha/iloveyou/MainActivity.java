package com.anvesha.iloveyou;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

public class MainActivity extends BridgeActivity {
    static final java.util.concurrent.atomic.AtomicReference<com.getcapacitor.JSObject> pendingNotification =
        new java.util.concurrent.atomic.AtomicReference<>();

    public static volatile boolean appInForeground = false;
    public static volatile String pendingWidgetTarget = null;
    public static final int REQ_PLAY_UPDATE = 1947;

    private AppUpdateManager appUpdateManager;
    private long lastPlayCheckAt = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(IncomingSharePlugin.class);
        registerPlugin(AppPermissionsPlugin.class);
        registerPlugin(AgnnuSqlitePlugin.class);
        super.onCreate(savedInstanceState);
        appUpdateManager = AppUpdateManagerFactory.create(this);
        dispatchNotificationIntent(getIntent());

        try {
            AgnnuSyncWorker.schedulePeriodicSync(this);
        } catch (Throwable ignored) {
        }
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        enableHighRefreshRate();

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                    if (webView == null) {
                        moveTaskToBack(true);
                        return;
                    }
                    webView.evaluateJavascript(
                        "(function(){return window.__agnnuOnBack ? Boolean(window.__agnnuOnBack()) : false;})()",
                        (res) -> {
                            if ("true".equals(res)) {
                                return;
                            }
                            runOnUiThread(() -> moveTaskToBack(true));
                        }
                    );
                }
            }
        );

        checkPlayStoreInAppUpdate(true);
    }

    public AppUpdateManager getAppUpdateManager() {
        if (appUpdateManager == null) {
            appUpdateManager = AppUpdateManagerFactory.create(this);
        }
        return appUpdateManager;
    }

    public void checkPlayStoreInAppUpdate(boolean allowStartNewFlow) {
        long now = System.currentTimeMillis();
        if (allowStartNewFlow && now - lastPlayCheckAt < 60_000L) {
            // Still resume any in-progress update immediately, throttle fresh prompts to 60s
            allowStartNewFlow = false;
        }
        if (allowStartNewFlow) {
            lastPlayCheckAt = now;
        }
        final boolean shouldPrompt = allowStartNewFlow;
        try {
            getAppUpdateManager().getAppUpdateInfo().addOnSuccessListener((AppUpdateInfo info) -> {
                if (info == null) return;
                int avail = info.updateAvailability();
                if (avail == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
                    && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                    startUpdateFlowSafe(info, AppUpdateType.IMMEDIATE);
                    return;
                }
                if (!shouldPrompt || avail != UpdateAvailability.UPDATE_AVAILABLE) {
                    return;
                }
                if (info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                    startUpdateFlowSafe(info, AppUpdateType.IMMEDIATE);
                } else if (info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                    startUpdateFlowSafe(info, AppUpdateType.FLEXIBLE);
                }
            });
        } catch (Throwable ignored) {
        }
    }

    private void startUpdateFlowSafe(AppUpdateInfo info, int updateType) {
        try {
            AppUpdateOptions opts = AppUpdateOptions.newBuilder(updateType)
                .setAllowAssetPackDeletion(false)
                .build();
            getAppUpdateManager().startUpdateFlowForResult(info, this, opts, REQ_PLAY_UPDATE);
        } catch (IntentSender.SendIntentException | RuntimeException ignored) {
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PLAY_UPDATE && resultCode != Activity.RESULT_OK) {
            // User cancelled Play popup; keep app usable silently and fallback modal can still remind gently
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (Intent.ACTION_SEND.equals(intent.getAction()) && getBridge() != null) {
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new Event('agnnu:incoming-share'))", null));
        }
        dispatchWidgetTargetIntent(intent);
        dispatchNotificationIntent(intent);
    }

    private void dispatchNotificationIntent(Intent intent) {
        if (intent == null) return;
        String target = intent.getStringExtra("agnnu_notification_target");
        if (target == null) return;
        String itemId = intent.getStringExtra("agnnu_notification_item");
        String slot = intent.getStringExtra("agnnu_notification_slot");
        String dateKey = intent.getStringExtra("agnnu_notification_date");
        intent.removeExtra("agnnu_notification_target");
        intent.removeExtra("agnnu_notification_item");
        intent.removeExtra("agnnu_notification_slot");
        intent.removeExtra("agnnu_notification_date");

        com.getcapacitor.JSObject notice = new com.getcapacitor.JSObject();
        notice.put("target", target);
        if (itemId != null && !itemId.isEmpty()) notice.put("itemId", itemId);
        if (slot != null && !slot.isEmpty()) notice.put("slot", slot);
        if (dateKey != null && !dateKey.isEmpty()) notice.put("dateKey", dateKey);
        pendingNotification.set(notice);
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(
                "window.dispatchEvent(new Event('agnnu:native-notification'));", null));
        }
    }

    private void dispatchWidgetTargetIntent(Intent intent) {
        if (intent == null) return;
        String target = intent.getStringExtra("agnnu_widget_target");
        if (target == null || target.isEmpty()) return;
        intent.removeExtra("agnnu_widget_target");
        if (!"couple".equals(target) && !"checkin".equals(target) && !"portrait".equals(target) && !"chat".equals(target)) {
            return;
        }
        pendingWidgetTarget = target;
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        String js = "(function(){window.__agnnuPendingWidgetTarget='" + target
            + "';window.dispatchEvent(new CustomEvent('agnnu:widget-action',{detail:'" + target + "'}));})();";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    public void onResume() {
        appInForeground = true;
        super.onResume();
        try {
            if (!PartnerSyncService.isRunning()) {
                PartnerSyncService.start(this);
            }
        } catch (Throwable ignored) {
        }
        checkPlayStoreInAppUpdate(true);
        dispatchWidgetTargetIntent(getIntent());
    }

    @Override
    public void onPause() {
        appInForeground = false;
        super.onPause();
    }

    private void enableHighRefreshRate() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        Display display = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
            ? getDisplay()
            : getWindowManager().getDefaultDisplay();
        if (display == null) return;

        Display.Mode current = display.getMode();
        Display.Mode bestMode = current;
        for (Display.Mode mode : display.getSupportedModes()) {
            if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                && mode.getPhysicalHeight() == current.getPhysicalHeight()
                && mode.getRefreshRate() > bestMode.getRefreshRate()) {
                bestMode = mode;
            }
        }
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.preferredDisplayModeId = bestMode.getModeId();
        getWindow().setAttributes(params);
    }
}
