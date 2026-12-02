package com.anvesha.iloveyou;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static volatile boolean appInForeground = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppPermissionsPlugin.class);
        registerPlugin(AgnnuSqlitePlugin.class);
        super.onCreate(savedInstanceState);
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
    }

    @Override
    public void onResume() {
        appInForeground = true;
        super.onResume();
        try {
            PartnerSyncService.start(this);
        } catch (Throwable ignored) {
        }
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
