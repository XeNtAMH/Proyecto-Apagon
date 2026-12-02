package com.guevara.rotacioncircuitos;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget de inicio: muestra el estado actual del circuito elegido y cuánto falta
 * para el próximo cambio. La PWA deja preparadas las transiciones; aquí solo se
 * leen, se pinta y se programa una alarma para el siguiente cambio.
 */
public class CircuitWidgetProvider extends AppWidgetProvider {

    static final String ACTION_REFRESH = "com.guevara.rotacioncircuitos.widget.REFRESH";
    private static final int REQUEST_CODE = 7301;
    private static final long NOW_MARGIN_MS = 1_000L;

    private static final String COLOR_POWER = "#69F0AE";
    private static final String COLOR_OUTAGE = "#FFB74D";
    private static final String COLOR_UNKNOWN = "#B0BEC5";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, manager, appWidgetId);
        }
        scheduleNextRefresh(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) {
            refreshAll(context);
            scheduleNextRefresh(context);
        }
    }

    @Override
    public void onEnabled(Context context) {
        refreshAll(context);
        scheduleNextRefresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        cancelRefresh(context);
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, CircuitWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    private static void updateWidget(
        Context context,
        AppWidgetManager manager,
        int appWidgetId
    ) {
        RemoteViews views = new RemoteViews(
            context.getPackageName(),
            R.layout.circuit_widget
        );

        Intent launch = context
            .getPackageManager()
            .getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pending = PendingIntent.getActivity(
                context,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_root, pending);
        }

        String circuitId = CircuitWidgetStore.circuitId(context);
        if (circuitId.isEmpty()) {
            views.setTextViewText(R.id.widget_title, context.getString(R.string.app_name));
            views.setTextViewText(
                R.id.widget_status,
                context.getString(R.string.widget_no_circuit)
            );
            views.setTextColor(R.id.widget_status, Color.parseColor(COLOR_UNKNOWN));
            views.setTextViewText(
                R.id.widget_detail,
                context.getString(R.string.widget_no_circuit_detail)
            );
            views.setTextViewText(
                R.id.widget_hint,
                context.getString(R.string.widget_tap_hint)
            );
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        String circuitName = CircuitWidgetStore.circuitName(context);
        String municipality = CircuitWidgetStore.municipality(context);
        views.setTextViewText(
            R.id.widget_title,
            circuitName.isEmpty() ? context.getString(R.string.app_name) : circuitName
        );

        JSONArray transitions = CircuitWidgetStore.transitions(context);
        if (transitions.length() == 0) {
            views.setTextViewText(
                R.id.widget_status,
                context.getString(R.string.widget_no_data)
            );
            views.setTextColor(R.id.widget_status, Color.parseColor(COLOR_UNKNOWN));
            views.setTextViewText(
                R.id.widget_detail,
                context.getString(R.string.widget_no_data_detail)
            );
            views.setTextViewText(
                R.id.widget_hint,
                municipality.isEmpty()
                    ? context.getString(R.string.widget_tap_hint)
                    : municipality
            );
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        long now = System.currentTimeMillis();
        String status = "outage";
        long nextAt = Long.MAX_VALUE;

        for (int index = 0; index < transitions.length(); index += 1) {
            JSONObject transition = transitions.optJSONObject(index);
            if (transition == null) continue;

            long at = transition.optLong("at", 0L);
            String value = transition.optString("status", "");
            if (at <= now) status = value;
            if (at > now && at < nextAt) nextAt = at;
        }

        boolean isPower = "power".equals(status);

        if (nextAt == Long.MAX_VALUE) {
            // Ya pasaron todas las transiciones conocidas: no se afirma un
            // estado que puede ser falso, se pide abrir la app.
            views.setTextViewText(
                R.id.widget_status,
                context.getString(R.string.widget_status_stale)
            );
            views.setTextColor(R.id.widget_status, Color.parseColor(COLOR_UNKNOWN));
            views.setTextViewText(
                R.id.widget_detail,
                context.getString(R.string.widget_stale)
            );
        } else {
            views.setTextViewText(
                R.id.widget_status,
                context.getString(
                    isPower ? R.string.widget_status_power : R.string.widget_status_outage
                )
            );
            views.setTextColor(
                R.id.widget_status,
                Color.parseColor(isPower ? COLOR_POWER : COLOR_OUTAGE)
            );

            long totalMinutes = Math.max(1L, (nextAt - now + 59_999L) / 60_000L);
            String duration = formatMinutes(totalMinutes);
            views.setTextViewText(
                R.id.widget_detail,
                context.getString(
                    isPower ? R.string.widget_outage_in : R.string.widget_power_in,
                    duration
                )
            );
        }

        views.setTextViewText(
            R.id.widget_hint,
            municipality.isEmpty()
                ? context.getString(R.string.widget_tap_hint)
                : municipality + " · " + context.getString(R.string.widget_tap_hint)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    static void scheduleNextRefresh(Context context) {
        cancelRefresh(context);

        JSONArray transitions = CircuitWidgetStore.transitions(context);
        long now = System.currentTimeMillis();
        long nextAt = Long.MAX_VALUE;

        for (int index = 0; index < transitions.length(); index += 1) {
            JSONObject transition = transitions.optJSONObject(index);
            if (transition == null) continue;
            long at = transition.optLong("at", 0L);
            if (at > now && at < nextAt) nextAt = at;
        }

        if (nextAt == Long.MAX_VALUE) return;

        AlarmManager manager = (AlarmManager) context.getSystemService(
            Context.ALARM_SERVICE
        );
        if (manager == null) return;

        Intent intent = new Intent(context, CircuitWidgetProvider.class);
        intent.setAction(ACTION_REFRESH);
        PendingIntent pending = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        long triggerAt = nextAt + NOW_MARGIN_MS;

        try {
            if (
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                !manager.canScheduleExactAlarms()
            ) {
                // Sin permiso de alarmas exactas se acepta una entrega aproximada.
                manager.setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pending
                );
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                manager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pending
                );
            } else {
                manager.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pending);
            }
        } catch (SecurityException ignored) {
            manager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                triggerAt,
                pending
            );
        }
    }

    static void cancelRefresh(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(
            Context.ALARM_SERVICE
        );
        if (manager == null) return;

        Intent intent = new Intent(context, CircuitWidgetProvider.class);
        intent.setAction(ACTION_REFRESH);
        PendingIntent pending = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        manager.cancel(pending);
        pending.cancel();
    }

    private static String formatMinutes(long totalMinutes) {
        long days = totalMinutes / 1_440L;
        long hours = (totalMinutes % 1_440L) / 60L;
        long minutes = totalMinutes % 60L;

        if (days > 0) return days + " d " + hours + " h";
        if (hours > 0) return hours + " h " + minutes + " min";
        return minutes + " min";
    }
}
