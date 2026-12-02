package com.guevara.rotacioncircuitos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Las alarmas se pierden al reiniciar. También hay que repintar si cambia la
 * hora, la zona horaria, se actualiza el APK o se concede el permiso de alarmas
 * exactas.
 */
public class CircuitWidgetBootReceiver extends BroadcastReceiver {

    private static final String ACTION_EXACT_ALARM_PERMISSION_CHANGED =
        "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            ACTION_EXACT_ALARM_PERMISSION_CHANGED.equals(action)
        ) {
            CircuitWidgetProvider.refreshAll(context);
            CircuitWidgetProvider.scheduleNextRefresh(context);
        }
    }
}
