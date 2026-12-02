package com.guevara.rotacioncircuitos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Notificación fija con el estado del circuito. Se actualiza con la misma alarma
 * que el widget, así que no necesita ejecutar JavaScript ni un servicio en
 * segundo plano.
 */
final class CircuitNotification {

    private static final String CHANNEL_ID = "circuit_status";
    private static final int NOTIFICATION_ID = 7302;

    private CircuitNotification() {}

    @SuppressWarnings("deprecation")
    static void update(Context context) {
        if (!CircuitWidgetStore.persistentNotificationEnabled(context)) {
            cancel(context);
            return;
        }

        CircuitStatusSnapshot snapshot = CircuitStatusSnapshot.read(context);
        if (snapshot.circuitId.isEmpty()) {
            cancel(context);
            return;
        }

        NotificationManager manager = (NotificationManager) context.getSystemService(
            Context.NOTIFICATION_SERVICE
        );
        if (manager == null) return;

        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
            !manager.areNotificationsEnabled()
        ) {
            return;
        }

        ensureChannel(context, manager);

        String title = snapshot.circuitName.isEmpty()
            ? context.getString(R.string.app_name)
            : snapshot.circuitName;

        boolean liveCountdown =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && snapshot.hasUpcoming;

        String text;
        if (!snapshot.hasTransitions) {
            text = context.getString(R.string.notification_no_data);
        } else if (!snapshot.hasUpcoming) {
            text = context.getString(R.string.notification_stale);
        } else if (liveCountdown) {
            // El cronómetro del sistema muestra el tiempo restante sin que la
            // app tenga que despertarse cada minuto.
            text = context.getString(
                snapshot.isPower
                    ? R.string.notification_power_countdown
                    : R.string.notification_outage_countdown
            );
        } else {
            String duration = CircuitStatusSnapshot.formatMinutes(
                snapshot.minutesToNext
            );
            if (snapshot.isPower) {
                text = context
                    .getResources()
                    .getQuantityString(
                        R.plurals.notification_power,
                        (int) Math.min((long) Integer.MAX_VALUE, snapshot.minutesToNext),
                        duration
                    );
            } else {
                text = context.getString(R.string.notification_outage, duration);
            }
        }

        Notification.Builder builder =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);

        builder
            .setSmallIcon(R.drawable.ic_notification_bolt)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STATUS)
            .setVisibility(Notification.VISIBILITY_PUBLIC);

        if (liveCountdown) {
            builder
                .setWhen(snapshot.nextAt)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setShowWhen(true);
        } else {
            builder.setShowWhen(false);
        }

        if (!snapshot.municipality.isEmpty()) {
            builder.setSubText(snapshot.municipality);
        }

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
            builder.setContentIntent(pending);
        }

        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Android 13+ puede denegar POST_NOTIFICATIONS.
        }
    }

    static void cancel(Context context) {
        NotificationManager manager = (NotificationManager) context.getSystemService(
            Context.NOTIFICATION_SERVICE
        );
        if (manager != null) manager.cancel(NOTIFICATION_ID);
    }

    private static void ensureChannel(
        Context context,
        NotificationManager manager
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription(
            context.getString(R.string.notification_channel_description)
        );
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }
}
