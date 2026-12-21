package com.ansh.sanatansangrah;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Reminders {

    static final String CHANNEL = "reminders";
    private static final String PREFS = "reminders";

    private Reminders() {
    }

    static void ensureChannel(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.channel_name), NotificationManager.IMPORTANCE_DEFAULT);
        manager.createNotificationChannel(channel);
    }

    static void save(Context context, String json) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        cancel(context, prefs.getString("list", "[]"));
        prefs.edit().putString("list", json).apply();
        schedule(context, json);
    }

    static void restore(Context context) {
        String json = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]");
        schedule(context, json);
    }

    private static PendingIntent intent(Context context, int id, String title, String body) {
        Intent intent = new Intent(context, AlarmReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancel(Context context, String json) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.getJSONObject(i);
                alarms.cancel(intent(context, item.getInt("id"), "", ""));
            }
        } catch (JSONException ignored) {
        }
    }

    private static void schedule(Context context, String json) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.getJSONObject(i);
                long at = item.getLong("at");
                if (at <= now) continue;
                PendingIntent pending = intent(context, item.getInt("id"), item.optString("title"), item.optString("body"));
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            }
        } catch (JSONException ignored) {
        }
    }
}
