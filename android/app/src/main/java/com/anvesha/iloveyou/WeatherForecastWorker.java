package com.anvesha.iloveyou;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.work.*;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public class WeatherForecastWorker extends Worker {
    static final String NAME = "agnnu_hourly_weather";
    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(NAME, Context.MODE_PRIVATE);
    }
    static void schedule(Context context) {
        Constraints constraints = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        PeriodicWorkRequest work = new PeriodicWorkRequest.Builder(WeatherForecastWorker.class, 1, TimeUnit.HOURS)
            .setConstraints(constraints).build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, work);
    }
    public WeatherForecastWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull @Override public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences prefs = prefs(ctx);
        String grid = prefs.getString("grid", "");
        if (grid.isEmpty() || ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.ACCESS_COARSE_LOCATION)
            != PackageManager.PERMISSION_GRANTED) return Result.success();
        HttpURLConnection conn = null;
        try {
            String[] coords = grid.split(",");
            conn = (HttpURLConnection) new URL("https://api.open-meteo.com/v1/forecast?latitude=" + coords[0]
                + "&longitude=" + coords[1] + "&hourly=temperature_2m,weather_code,is_day&forecast_hours=72&timeformat=unixtime").openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            JSONObject data = new JSONObject(body.toString());
            JSONObject hourly = data.getJSONObject("hourly");
            int count = hourly.getJSONArray("time").length();
            for (String field : new String[]{"weather_code","temperature_2m","is_day"})
                if (count == 0 || hourly.getJSONArray(field).length() != count) return Result.retry();
            JSONObject record = new JSONObject().put("grid", grid).put("fetchedAt", System.currentTimeMillis()).put("data", data);
            synchronized (WeatherForecastWorker.class) {
                if (grid.equals(prefs.getString("grid", ""))) prefs.edit().putString("forecast", record.toString()).apply();
            }
            return Result.success();
        } catch (Exception error) { return Result.retry(); }
        finally { if (conn != null) conn.disconnect(); }
    }
}
