package com.anvesha.iloveyou;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.DownloadManager;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import androidx.annotation.RequiresApi;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(
    name = "AppPermissions",
    permissions = {
        @Permission(strings = { Manifest.permission.CAMERA }, alias = "camera"),
        @Permission(strings = { Manifest.permission.ACCESS_FINE_LOCATION }, alias = "locationFine"),
        @Permission(strings = { Manifest.permission.ACCESS_COARSE_LOCATION }, alias = "locationCoarse"),
        @Permission(strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }, alias = "locationBackground"),
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class AppPermissionsPlugin extends Plugin {

    private static final String PREFS_NAME = "agnnu_perm_prefs";

    private SharedPreferences getPrefs() {
        return AgnnuSecurePrefs.open(getContext(), PREFS_NAME);
    }

    private void markAsked(String group) {
        getPrefs().edit().putBoolean("asked_" + group, true).apply();
    }

    private boolean isCameraGranted() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLocationGranted() {
        Context ctx = getContext();
        return (
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
        );
    }

    private boolean isBackgroundLocationGranted() {
        if (!isLocationGranted()) {
            return false;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.ACCESS_BACKGROUND_LOCATION
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isNotificationsGranted() {
        Context ctx = getContext();
        boolean channelEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= 33) {
            return (
                ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED &&
                channelEnabled
            );
        }
        return channelEnabled;
    }

    private boolean isAlarmGranted() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return false;
        }
        return am.canScheduleExactAlarms();
    }

    private String resolveDeniedOrPrompt(String group, String... perms) {
        if (!getPrefs().getBoolean("asked_" + group, false)) {
            return "prompt";
        }
        Activity activity = getActivity();
        if (activity == null) {
            return "prompt";
        }
        for (String perm : perms) {
            if (ActivityCompat.shouldShowRequestPermissionRationale(activity, perm)) {
                return "prompt";
            }
        }
        return "denied";
    }

    private JSObject buildStatus() {
        String camera = isCameraGranted()
            ? "granted"
            : resolveDeniedOrPrompt("camera", Manifest.permission.CAMERA);

        String location = isLocationGranted()
            ? "granted"
            : resolveDeniedOrPrompt(
                "location",
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            );

        String notifications;
        if (isNotificationsGranted()) {
            notifications = "granted";
        } else if (Build.VERSION.SDK_INT >= 33) {
            notifications = resolveDeniedOrPrompt("notifications", Manifest.permission.POST_NOTIFICATIONS);
        } else {
            notifications = "denied";
        }

        String alarms = isAlarmGranted()
            ? "granted"
            : (getPrefs().getBoolean("asked_alarms", false) ? "denied" : "prompt");

        String locationBackground;
        if (isBackgroundLocationGranted()) {
            locationBackground = "granted";
        } else if (!isLocationGranted()) {
            locationBackground = "prompt";
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            locationBackground = resolveDeniedOrPrompt(
                "locationBackground",
                Manifest.permission.ACCESS_BACKGROUND_LOCATION
            );
        } else {
            locationBackground = "granted";
        }

        String battery = isIgnoringBatteryOptimizations()
            ? "granted"
            : (getPrefs().getBoolean("asked_battery", false) ? "denied" : "prompt");

        JSObject ret = new JSObject();
        ret.put("camera", camera);
        ret.put("location", location);
        ret.put("locationBackground", locationBackground);
        ret.put("notifications", notifications);
        ret.put("alarms", alarms);
        ret.put("battery", battery);
        return ret;
    }

    @PluginMethod
    public void checkStatus(PluginCall call) {
        call.resolve(buildStatus());
    }

    @PluginMethod
    public void requestAll(PluginCall call) {
        List<String> aliases = new ArrayList<>();
        if (!isCameraGranted()) {
            markAsked("camera");
            aliases.add("camera");
        }
        if (!isLocationGranted()) {
            markAsked("location");
            aliases.add("locationFine");
            aliases.add("locationCoarse");
        }
        if (!isNotificationsGranted() && Build.VERSION.SDK_INT >= 33) {
            markAsked("notifications");
            aliases.add("notifications");
        }

        if (aliases.isEmpty()) {
            if (!isAlarmGranted() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                markAsked("alarms");
                openExactAlarmSettingsInternal();
            }
            call.resolve(buildStatus());
            return;
        }
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "onPermissionResult");
    }

    @PluginMethod
    public void requestOne(PluginCall call) {
        String target = call.getString("permission", "");
        if ("camera".equals(target)) {
            if (isCameraGranted()) {
                call.resolve(buildStatus());
                return;
            }
            markAsked("camera");
            requestPermissionForAliases(new String[] { "camera" }, call, "onPermissionResult");
            return;
        }
        if ("location".equals(target)) {
            if (isLocationGranted()) {
                call.resolve(buildStatus());
                return;
            }
            markAsked("location");
            requestPermissionForAliases(
                new String[] { "locationFine", "locationCoarse" },
                call,
                "onPermissionResult"
            );
            return;
        }
        if ("locationBackground".equals(target)) {
            if (isBackgroundLocationGranted()) {
                call.resolve(buildStatus());
                return;
            }
            if (!isLocationGranted()) {
                markAsked("location");
                requestPermissionForAliases(
                    new String[] { "locationFine", "locationCoarse" },
                    call,
                    "onPermissionResult"
                );
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                markAsked("locationBackground");
                requestPermissionForAliases(
                    new String[] { "locationBackground" },
                    call,
                    "onPermissionResult"
                );
                return;
            }
            call.resolve(buildStatus());
            return;
        }
        if ("battery".equals(target)) {
            if (!isIgnoringBatteryOptimizations() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                markAsked("battery");
                requestIgnoreBatteryOptimizations(call);
                return;
            }
            call.resolve(buildStatus());
            return;
        }
        if ("notifications".equals(target)) {
            if (isNotificationsGranted()) {
                call.resolve(buildStatus());
                return;
            }
            if (Build.VERSION.SDK_INT >= 33) {
                markAsked("notifications");
                requestPermissionForAliases(new String[] { "notifications" }, call, "onPermissionResult");
            } else {
                openNotificationSettingsInternal();
                call.resolve(buildStatus());
            }
            return;
        }
        if ("alarms".equals(target)) {
            if (!isAlarmGranted() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                markAsked("alarms");
                openExactAlarmSettingsInternal();
            }
            call.resolve(buildStatus());
            return;
        }
        call.resolve(buildStatus());
    }

    private void openExactAlarmSettingsInternal() {
        Intent intent = new Intent();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            intent.setAction(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        } else {
            intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallback.setData(Uri.fromParts("package", getContext().getPackageName(), null));
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(fallback);
        }
    }

    @PermissionCallback
    private void onPermissionResult(PluginCall call) {
        call.resolve(buildStatus());
    }

    private void openNotificationSettingsInternal() {
        Intent intent = new Intent();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void startBackgroundSync(PluginCall call) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(getContext(), PartnerSyncService.PREFS_NAME);
        String previousMe = PartnerSyncService.resolveEffectiveMe(prefs);
        SharedPreferences.Editor ed = prefs.edit();
        ed.putBoolean("enabled", call.getBoolean("enabled", true));
        if (call.getData().has("sharingLocation")) {
            ed.putBoolean("sharingLocation", call.getBoolean("sharingLocation", true));
        }
        String projectId = call.getString("projectId", "");
        String apiKey = call.getString("apiKey", "");
        String ownerRole = call.getString("ownerRole", "");
        String deviceId = call.getString("deviceId", "");
        String me = call.getString("me", "");
        if ("anuj".equals(ownerRole) || "anvesha".equals(ownerRole)) {
            me = ownerRole;
            ed.putString("ownerRole", ownerRole);
        }
        String partnerId = ("anuj".equals(me) || "anvesha".equals(me))
            ? ("anuj".equals(me) ? "anvesha" : "anuj")
            : call.getString("partnerId", "");
        String partnerName = call.getString("partnerName", "");
        if (!projectId.isEmpty()) ed.putString("projectId", projectId);
        if (!apiKey.isEmpty()) ed.putString("apiKey", apiKey);
        if (!deviceId.isEmpty()) ed.putString("deviceId", deviceId);
        if (!me.isEmpty()) ed.putString("me", me);
        if (!partnerId.isEmpty()) ed.putString("partnerId", partnerId);
        if (!partnerName.isEmpty()) ed.putString("partnerName", partnerName);
        ed.apply();

        String idToken = call.getString("idToken", "");
        String refreshToken = call.getString("refreshToken", "");
        long expiresAt = call.getData().optLong("expiresAt", 0L);
        AgnnuFirebaseAuthClient.saveTokens(getContext(), idToken, refreshToken, expiresAt);

        boolean identityChanged = !me.isEmpty() && !me.equals(previousMe);
        if (prefs.getBoolean("enabled", true)) {
            PartnerSyncService.start(getContext(), identityChanged);
            AgnnuSyncWorker.schedulePeriodicSync(getContext());
        } else {
            PartnerSyncService.stop(getContext());
        }

        JSObject ret = new JSObject();
        ret.put("running", PartnerSyncService.isRunning());
        ret.put("enabled", prefs.getBoolean("enabled", true));
        call.resolve(ret);
    }

    @PluginMethod
    public void stopBackgroundSync(PluginCall call) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(getContext(), PartnerSyncService.PREFS_NAME);
        prefs.edit().putBoolean("enabled", false).apply();
        PartnerSyncService.stop(getContext());
        JSObject ret = new JSObject();
        ret.put("running", false);
        ret.put("enabled", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void syncAuthTokens(PluginCall call) {
        boolean clear = call.getBoolean("clear", false);
        if (clear) {
            AgnnuFirebaseAuthClient.clearTokens(getContext());
        } else {
            String idToken = call.getString("idToken", "");
            String refreshToken = call.getString("refreshToken", "");
            long expiresAt = call.getData().optLong("expiresAt", 0L);
            AgnnuFirebaseAuthClient.saveTokens(getContext(), idToken, refreshToken, expiresAt);
        }
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void getBackgroundSyncStatus(PluginCall call) {
        SharedPreferences prefs = AgnnuSecurePrefs.open(getContext(), PartnerSyncService.PREFS_NAME);
        JSObject ret = new JSObject();
        ret.put("running", PartnerSyncService.isRunning());
        ret.put("enabled", prefs.getBoolean("enabled", true));
        ret.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizations());
        call.resolve(ret);
    }

    private boolean isIgnoringBatteryOptimizations() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        } catch (Throwable ignored) {
            return true;
        }
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || isIgnoringBatteryOptimizations()) {
            call.resolve(new JSObject().put("ignoring", true));
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("opened", true).put("ignoring", false));
        } catch (Throwable ignored) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve(new JSObject().put("opened", true).put("ignoring", false));
            } catch (Throwable err) {
                call.resolve(new JSObject().put("opened", false).put("ignoring", false));
            }
        }
    }

    private boolean isBiometricHardwareReady() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return canAuthApi30();
        }
        if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q) {
            return canAuthApi29();
        }
        if (Build.VERSION.SDK_INT == Build.VERSION_CODES.P) {
            KeyguardManager km = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
            return (
                getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) &&
                km != null &&
                km.isDeviceSecure()
            );
        }
        return false;
    }

    @RequiresApi(api = Build.VERSION_CODES.R)
    private boolean canAuthApi30() {
        try {
            BiometricManager bm = getContext().getSystemService(BiometricManager.class);
            if (bm == null) return false;
            int res = bm.canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG |
                BiometricManager.Authenticators.BIOMETRIC_WEAK
            );
            return res == BiometricManager.BIOMETRIC_SUCCESS;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @RequiresApi(api = Build.VERSION_CODES.Q)
    private boolean canAuthApi29() {
        try {
            BiometricManager bm = getContext().getSystemService(BiometricManager.class);
            if (bm == null) return false;
            return bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @PluginMethod
    public void checkBiometricAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", isBiometricHardwareReady());
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || !isBiometricHardwareReady()) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("error", "Biometric unlock is unavailable on this device");
            call.resolve(ret);
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("error", "Activity unavailable");
            call.resolve(ret);
            return;
        }
        String title = call.getString("title", "Unlock Agnnu");
        String subtitle = call.getString("subtitle", "Use your fingerprint or face");
        activity.runOnUiThread(() -> showNativeBiometricPrompt(activity, title, subtitle, call));
    }

    @RequiresApi(api = Build.VERSION_CODES.P)
    private void showNativeBiometricPrompt(Activity activity, String title, String subtitle, PluginCall call) {
        AtomicBoolean settled = new AtomicBoolean(false);
        try {
            if (activity.isFinishing() || activity.isDestroyed()) {
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("cancelled", true);
                ret.put("error", "Activity closing");
                call.resolve(ret);
                return;
            }
            BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
                .setTitle(title)
                .setSubtitle(subtitle);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                builder.setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG |
                    BiometricManager.Authenticators.BIOMETRIC_WEAK
                );
            }
            builder.setNegativeButton("Use App PIN", ContextCompat.getMainExecutor(activity), (dialog, which) -> {
                if (settled.compareAndSet(false, true)) {
                    JSObject ret = new JSObject();
                    ret.put("success", false);
                    ret.put("cancelled", true);
                    ret.put("error", "Use App PIN instead");
                    call.resolve(ret);
                }
            });

            BiometricPrompt prompt = builder.build();
            CancellationSignal cancel = new CancellationSignal();
            prompt.authenticate(
                cancel,
                ContextCompat.getMainExecutor(activity),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        if (settled.compareAndSet(false, true)) {
                            JSObject ret = new JSObject();
                            ret.put("success", true);
                            call.resolve(ret);
                        }
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        if (settled.compareAndSet(false, true)) {
                            JSObject ret = new JSObject();
                            ret.put("success", false);
                            ret.put(
                                "cancelled",
                                errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED ||
                                errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ||
                                errorCode == 13
                            );
                            ret.put("error", errString != null ? errString.toString() : "Biometric cancelled");
                            call.resolve(ret);
                        }
                    }
                }
            );
        } catch (Throwable t) {
            if (settled.compareAndSet(false, true)) {
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("cancelled", true);
                ret.put("error", t.getMessage() != null ? t.getMessage() : "Biometric prompt unavailable");
                call.resolve(ret);
            }
        }
    }

    public static JSObject readLocalDeviceStatus(Context ctx, String powerState) {
        JSObject ret = new JSObject();
        if (ctx == null) return ret;

        String ringerMode = "normal";
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int mode = am.getRingerMode();
                if (mode == AudioManager.RINGER_MODE_SILENT) ringerMode = "silent";
                else if (mode == AudioManager.RINGER_MODE_VIBRATE) ringerMode = "vibrate";
            }
        } catch (Exception ignored) {
        }

        boolean dndActive = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    int filter = nm.getCurrentInterruptionFilter();
                    dndActive = filter != NotificationManager.INTERRUPTION_FILTER_ALL
                        && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN;
                }
            }
        } catch (Exception ignored) {
        }

        boolean airplaneMode = false;
        try {
            airplaneMode = Settings.Global.getInt(
                ctx.getContentResolver(),
                Settings.Global.AIRPLANE_MODE_ON,
                0
            ) != 0;
        } catch (Exception ignored) {
        }

        int batteryPct = -1;
        boolean charging = false;
        String batteryHealth = "good";
        String chargeSource = "none";
        try {
            Intent batteryIntent = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batteryIntent != null) {
                int level = batteryIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryIntent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (level >= 0 && scale > 0) {
                    batteryPct = Math.max(0, Math.min(100, Math.round((level * 100f) / scale)));
                }
                int status = batteryIntent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                int plugged = batteryIntent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
                charging = status == BatteryManager.BATTERY_STATUS_CHARGING
                    || status == BatteryManager.BATTERY_STATUS_FULL
                    || plugged != 0;
                if (plugged == BatteryManager.BATTERY_PLUGGED_AC) chargeSource = "ac";
                else if (plugged == BatteryManager.BATTERY_PLUGGED_USB) chargeSource = "usb";
                else if (plugged == BatteryManager.BATTERY_PLUGGED_WIRELESS) chargeSource = "wireless";
                else if (charging) chargeSource = "ac";
                int health = batteryIntent.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_GOOD);
                if (health == BatteryManager.BATTERY_HEALTH_OVERHEAT) batteryHealth = "overheat";
                else if (health == BatteryManager.BATTERY_HEALTH_COLD) batteryHealth = "cold";
                else if (health == BatteryManager.BATTERY_HEALTH_DEAD) batteryHealth = "dead";
                else if (health == BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE) batteryHealth = "over_voltage";
            }
            BatteryManager bm = (BatteryManager) ctx.getSystemService(Context.BATTERY_SERVICE);
            if (bm != null) {
                int directCap = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                if (directCap >= 0 && directCap <= 100) {
                    batteryPct = directCap;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    boolean bmCharging = bm.isCharging();
                    if (bmCharging) {
                        charging = true;
                        if ("none".equals(chargeSource)) chargeSource = "ac";
                    }
                }
            }
        } catch (Exception ignored) {
        }

        String network = "offline";
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network active = cm.getActiveNetwork();
                NetworkCapabilities caps = active != null ? cm.getNetworkCapabilities(active) : null;
                if (caps != null) {
                    if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                        network = "wifi";
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                        network = "mobile";
                    } else {
                        network = "online";
                    }
                }
            }
        } catch (Exception ignored) {
        }

        ret.put("ringerMode", ringerMode);
        ret.put("dndActive", dndActive);
        ret.put("airplaneMode", airplaneMode);
        if (batteryPct >= 0) ret.put("batteryPct", batteryPct);
        ret.put("batteryHealth", batteryHealth);
        ret.put("charging", charging);
        ret.put("chargeSource", chargeSource);
        ret.put("network", network);
        ret.put("powerState", powerState != null ? powerState : "on");
        ret.put("platform", "Android");
        ret.put("updatedAt", System.currentTimeMillis());
        return ret;
    }

    @PluginMethod
    public void getDeviceStatus(PluginCall call) {
        call.resolve(readLocalDeviceStatus(getContext(), "on"));
    }

    public static Location readBestLastLocation(Context ctx) {
        if (ctx == null) return null;
        boolean fine = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) return null;

        LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return null;

        String[] providers = new String[] {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? LocationManager.FUSED_PROVIDER : "fused",
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        };
        Location best = null;
        for (String provider : providers) {
            if (provider == null) continue;
            try {
                Location candidate = lm.getLastKnownLocation(provider);
                if (candidate == null) continue;
                if (candidate.getLatitude() == 0.0 && candidate.getLongitude() == 0.0) continue;
                if (best == null || candidate.getTime() > best.getTime()) {
                    best = candidate;
                }
            } catch (Exception ignored) {
            }
        }
        return best;
    }

    private static JSObject locationToJson(Location loc) {
        JSObject ret = new JSObject();
        ret.put("granted", loc != null);
        if (loc != null) {
            ret.put("lat", Math.round(loc.getLatitude() * 100000.0) / 100000.0);
            ret.put("lng", Math.round(loc.getLongitude() * 100000.0) / 100000.0);
            ret.put("accuracy", Math.round(loc.getAccuracy()));
            ret.put("provider", loc.getProvider() != null ? loc.getProvider() : "native");
            ret.put("updatedAt", loc.getTime() > 0 ? loc.getTime() : System.currentTimeMillis());
        }
        return ret;
    }

    @PluginMethod
    public void syncWeatherPreferences(PluginCall call) {
        Context ctx = getContext();
        JSObject result = new JSObject();
        synchronized (WeatherForecastWorker.class) {
            SharedPreferences prefs = WeatherForecastWorker.prefs(ctx);
            String grid = call.getString("grid", "");
            if (!Boolean.TRUE.equals(call.getBoolean("enabled", false)) || !isLocationGranted()) {
                prefs.edit().clear().apply();
                androidx.work.WorkManager.getInstance(ctx).cancelUniqueWork(WeatherForecastWorker.NAME);
            } else {
                if (grid.matches("-?[0-9]{1,3}\\.[0-9],-?[0-9]{1,3}\\.[0-9]")) {
                    if (!grid.equals(prefs.getString("grid", ""))) prefs.edit().putString("grid", grid).remove("forecast").apply();
                    WeatherForecastWorker.schedule(ctx);
                }
                result.put("forecast", prefs.getString("forecast", ""));
            }
        }
        call.resolve(result);
    }

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        if (!isLocationGranted()) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("status", buildStatus().getString("location", "prompt"));
            call.resolve(ret);
            return;
        }

        boolean forceRefresh = Boolean.TRUE.equals(call.getBoolean("forceRefresh", false));
        Context ctx = getContext();
        Location cached = readBestLastLocation(ctx);
        long now = System.currentTimeMillis();
        if (!forceRefresh && cached != null && (now - cached.getTime()) < 20_000L) {
            call.resolve(locationToJson(cached));
            return;
        }

        LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            call.resolve(locationToJson(cached));
            return;
        }

        String activeProvider = null;
        String[] candidates = new String[] {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? LocationManager.FUSED_PROVIDER : null,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.GPS_PROVIDER
        };
        for (String provider : candidates) {
            if (provider == null) continue;
            try {
                if (lm.isProviderEnabled(provider)) {
                    activeProvider = provider;
                    break;
                }
            } catch (Exception ignored) {
            }
        }

        if (activeProvider == null) {
            call.resolve(locationToJson(cached));
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                lm.getCurrentLocation(
                    activeProvider,
                    null,
                    ContextCompat.getMainExecutor(ctx),
                    (loc) -> call.resolve(locationToJson(loc != null ? loc : cached))
                );
                return;
            } catch (Exception ignored) {
                call.resolve(locationToJson(cached));
                return;
            }
        }

        AtomicBoolean done = new AtomicBoolean(false);
        Handler mainHandler = new Handler(Looper.getMainLooper());
        LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location loc) {
                if (done.compareAndSet(false, true)) {
                    try { lm.removeUpdates(this); } catch (Exception ignored) {}
                    call.resolve(locationToJson(loc != null ? loc : cached));
                }
            }
            @Override public void onStatusChanged(String p, int s, Bundle e) {}
            @Override public void onProviderEnabled(String p) {}
            @Override public void onProviderDisabled(String p) {}
        };
        try {
            lm.requestSingleUpdate(activeProvider, listener, Looper.getMainLooper());
            mainHandler.postDelayed(() -> {
                if (done.compareAndSet(false, true)) {
                    try { lm.removeUpdates(listener); } catch (Exception ignored) {}
                    call.resolve(locationToJson(readBestLastLocation(ctx)));
                }
            }, 6000L);
        } catch (Exception ignored) {
            if (done.compareAndSet(false, true)) {
                call.resolve(locationToJson(cached));
            }
        }
    }

    @PluginMethod
    public void updateWidgetState(PluginCall call) {
        try {
            String partnerName = call.getString("partnerName", "");
            String dayLabel = call.getString("dayLabel", "");
            boolean partnerOnline = Boolean.TRUE.equals(call.getBoolean("partnerOnline", false));
            long partnerLastSeenAt = call.getData().optLong("partnerLastSeenAt", 0L);
            int batteryPct = call.getInt("batteryPct", -1);
            boolean charging = Boolean.TRUE.equals(call.getBoolean("charging", false));
            String ringerMode = call.getString("ringerMode", "");
            boolean dndActive = Boolean.TRUE.equals(call.getBoolean("dndActive", false));
            String mood = call.getString("mood", "");
            String distanceLabel = call.getString("distanceLabel", "");
            String dailyStatusLine = call.getString("dailyStatusLine", "");
            String nextEventLabel = call.getString("nextEventLabel", "");
            String whisperText = call.getString("whisperText", "");
            String whisperSender = call.getString("whisperSender", "");
            long whisperAt = call.getData().optLong("whisperAt", 0L);
            String albumImageUrl = call.getString("albumImageUrl", "");
            String albumLabel = call.getString("albumLabel", "");

            AgnnuWidgetStore.saveFromForeground(
                getContext(),
                partnerName,
                dayLabel,
                partnerOnline,
                partnerLastSeenAt,
                batteryPct,
                charging,
                ringerMode,
                dndActive,
                mood,
                distanceLabel,
                dailyStatusLine,
                nextEventLabel,
                whisperText,
                whisperSender,
                whisperAt,
                albumImageUrl,
                albumLabel
            );
            AgnnuCoupleWidgetProvider.refreshAll(getContext());
            call.resolve(new JSObject().put("ok", true));
        } catch (Throwable t) {
            call.resolve(new JSObject().put("ok", false));
        }
    }

    @PluginMethod
    public void checkPlayStoreUpdate(PluginCall call) {
        try {
            AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
            manager.getAppUpdateInfo()
                .addOnSuccessListener((info) -> {
                    JSObject ret = new JSObject();
                    boolean available = info != null && info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE;
                    ret.put("available", available);
                    ret.put("availableVersionCode", info != null ? info.availableVersionCode() : 0);
                    ret.put("immediateAllowed", info != null && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    ret.put("flexibleAllowed", info != null && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                    call.resolve(ret);
                })
                .addOnFailureListener((err) -> {
                    JSObject ret = new JSObject();
                    ret.put("available", false);
                    ret.put("error", err != null ? err.getMessage() : "unavailable");
                    call.resolve(ret);
                });
        } catch (Throwable t) {
            JSObject ret = new JSObject();
            ret.put("available", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void startPlayStoreUpdate(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("started", false));
            return;
        }
        try {
            AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
            manager.getAppUpdateInfo()
                .addOnSuccessListener((info) -> {
                    if (info == null || info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE) {
                        call.resolve(new JSObject().put("started", false));
                        return;
                    }
                    int type = info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
                        ? AppUpdateType.IMMEDIATE
                        : (info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) ? AppUpdateType.FLEXIBLE : -1);
                    if (type < 0) {
                        call.resolve(new JSObject().put("started", false));
                        return;
                    }
                    try {
                        manager.startUpdateFlowForResult(
                            info,
                            activity,
                            AppUpdateOptions.newBuilder(type).setAllowAssetPackDeletion(false).build(),
                            MainActivity.REQ_PLAY_UPDATE
                        );
                        call.resolve(new JSObject().put("started", true));
                    } catch (Throwable t) {
                        call.resolve(new JSObject().put("started", false));
                    }
                })
                .addOnFailureListener((err) -> call.resolve(new JSObject().put("started", false)));
        } catch (Throwable t) {
            call.resolve(new JSObject().put("started", false));
        }
    }

    @PluginMethod
    public void openPlayStore(PluginCall call) {
        String pkg = getContext().getPackageName();
        try {
            Intent marketIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
            marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(marketIntent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception ignored) {
            try {
                Intent webIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + pkg)
                );
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(webIntent);
                call.resolve(new JSObject().put("opened", true));
            } catch (Exception e) {
                call.resolve(new JSObject().put("opened", false));
            }
        }
    }

    @PluginMethod
    public void addCalendarEvent(PluginCall call) {
        try {
            String title = call.getString("title", "Special Day · Agnnu");
            String description = call.getString("description", "Agnnu couple reminder");
            long beginTime = call.getData().optLong("beginTime", System.currentTimeMillis());
            long endTime = call.getData().optLong("endTime", beginTime + 3600_000L);
            boolean allDay = Boolean.TRUE.equals(call.getBoolean("allDay", true));
            String rrule = call.getString("rrule", "FREQ=YEARLY");

            Intent intent = new Intent(Intent.ACTION_INSERT)
                .setData(CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.Events.TITLE, title)
                .putExtra(CalendarContract.Events.DESCRIPTION, description)
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, beginTime)
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endTime)
                .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, allDay)
                .putExtra(CalendarContract.Events.HAS_ALARM, 1);
            if (rrule != null && !rrule.isEmpty()) {
                intent.putExtra(CalendarContract.Events.RRULE, rrule);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Throwable t) {
            call.resolve(new JSObject().put("opened", false));
        }
    }

    @PluginMethod
    public void consumePendingNotificationTarget(PluginCall call) {
        JSObject target = MainActivity.pendingNotification.getAndSet(null);
        call.resolve(target != null ? target : new JSObject());
    }

    @PluginMethod
    public void consumePendingWidgetTarget(PluginCall call) {
        String target = MainActivity.pendingWidgetTarget;
        MainActivity.pendingWidgetTarget = null;
        JSObject ret = new JSObject();
        ret.put("target", target != null ? target : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        final String dataUrl = call.getString("dataUrl", "");
        final String remoteUrl = call.getString("url", "");
        String rawName = call.getString("fileName", "agnnu-memory.jpg");
        final String fileName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");

        new Thread(() -> {
            try {
                byte[] bytes = null;
                String mimeType = "image/jpeg";

                if (dataUrl != null && dataUrl.startsWith("data:image/")) {
                    int commaIdx = dataUrl.indexOf(',');
                    if (commaIdx > 0) {
                        String meta = dataUrl.substring(5, commaIdx);
                        int semiIdx = meta.indexOf(';');
                        if (semiIdx > 0) mimeType = meta.substring(0, semiIdx);
                        bytes = Base64.decode(dataUrl.substring(commaIdx + 1), Base64.DEFAULT);
                    }
                } else if (remoteUrl != null && remoteUrl.startsWith("https://")) {
                    HttpURLConnection conn = (HttpURLConnection) new URL(remoteUrl).openConnection();
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(15000);
                    conn.setRequestMethod("GET");
                    if (conn.getResponseCode() == 200) {
                        String ct = conn.getContentType();
                        if (ct != null && ct.startsWith("image/")) {
                            mimeType = ct.split(";")[0].trim();
                        }
                        try (InputStream is = conn.getInputStream(); ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                            byte[] buf = new byte[8192];
                            int len;
                            while ((len = is.read(buf)) != -1) {
                                bos.write(buf, 0, len);
                            }
                            bytes = bos.toByteArray();
                        }
                    }
                    conn.disconnect();
                }

                if (bytes != null && bytes.length > 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Agnnu");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);

                    ContentResolver resolver = getContext().getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream os = resolver.openOutputStream(uri)) {
                            if (os != null) os.write(bytes);
                        }
                        values.clear();
                        values.put(MediaStore.Images.Media.IS_PENDING, 0);
                        resolver.update(uri, values, null, null);
                        call.resolve(new JSObject().put("saved", true).put("location", "Pictures/Agnnu"));
                        return;
                    }
                }

                if (remoteUrl != null && remoteUrl.startsWith("https://")) {
                    DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(remoteUrl));
                        req.setTitle(fileName);
                        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                        dm.enqueue(req);
                        call.resolve(new JSObject().put("saved", true).put("location", "Downloads"));
                        return;
                    }
                }
                call.resolve(new JSObject().put("saved", false));
            } catch (Throwable t) {
                call.resolve(new JSObject().put("saved", false).put("error", t.getMessage()));
            }
        }).start();
    }
}
