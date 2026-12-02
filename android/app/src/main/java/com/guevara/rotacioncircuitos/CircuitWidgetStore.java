package com.guevara.rotacioncircuitos;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;

/** Persistencia mínima compartida entre el plugin y el widget. */
final class CircuitWidgetStore {

    private static final String PREFS = "circuit_widget";
    private static final String KEY_ID = "circuit_id";
    private static final String KEY_NAME = "circuit_name";
    private static final String KEY_MUNICIPALITY = "municipality";
    private static final String KEY_UPDATED_AT = "updated_at";
    private static final String KEY_PERSISTENT = "persistent_notification";
    private static final String KEY_TRANSITIONS = "transitions";

    private CircuitWidgetStore() {}

    static void save(
        Context context,
        String circuitId,
        String circuitName,
        String municipality,
        String updatedAt,
        boolean persistentNotification,
        JSONArray transitions
    ) {
        prefs(context)
            .edit()
            .putString(KEY_ID, circuitId)
            .putString(KEY_NAME, circuitName)
            .putString(KEY_MUNICIPALITY, municipality)
            .putString(KEY_UPDATED_AT, updatedAt)
            .putBoolean(KEY_PERSISTENT, persistentNotification)
            .putString(KEY_TRANSITIONS, transitions == null ? "[]" : transitions.toString())
            .apply();
    }

    static void clear(Context context) {
        prefs(context).edit().clear().apply();
    }

    static String circuitId(Context context) {
        return value(context, KEY_ID);
    }

    static String circuitName(Context context) {
        return value(context, KEY_NAME);
    }

    static String municipality(Context context) {
        return value(context, KEY_MUNICIPALITY);
    }

    static String updatedAt(Context context) {
        return value(context, KEY_UPDATED_AT);
    }

    static boolean persistentNotificationEnabled(Context context) {
        return prefs(context).getBoolean(KEY_PERSISTENT, false);
    }

    static JSONArray transitions(Context context) {
        try {
            return new JSONArray(value(context, KEY_TRANSITIONS, "[]"));
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    private static String value(Context context, String key) {
        return value(context, key, "");
    }

    private static String value(Context context, String key, String fallback) {
        String stored = prefs(context).getString(key, fallback);
        return stored == null ? fallback : stored;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
