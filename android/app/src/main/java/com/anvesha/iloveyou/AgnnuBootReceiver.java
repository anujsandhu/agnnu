package com.anvesha.iloveyou;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/**
 * Restores WorkManager periodic & immediate device/partner sync after reboot or Play Store update.
 */
public class AgnnuBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
            && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            return;
        }
        Context appCtx = context.getApplicationContext();
        SharedPreferences prefs = AgnnuSecurePrefs.open(appCtx, PartnerSyncService.PREFS_NAME);
        if (!prefs.getBoolean("enabled", true)) {
            return;
        }
        AgnnuSyncWorker.schedulePeriodicSync(appCtx);
        AgnnuSyncWorker.enqueueImmediateWhenConnected(appCtx);
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            PartnerSyncService.start(appCtx);
        }
    }
}
