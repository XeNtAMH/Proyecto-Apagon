package com.guevara.rotacioncircuitos;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Estado del circuito calculado a partir de las transiciones que dejó la PWA.
 * Lo comparten el widget y la notificación fija para que ambos digan lo mismo.
 */
final class CircuitStatusSnapshot {

    final String circuitId;
    final String circuitName;
    final String municipality;
    final boolean hasTransitions;
    final boolean isPower;
    final boolean hasUpcoming;
    /** Epoch ms del próximo cambio, o `Long.MAX_VALUE` si no queda ninguno. */
    final long nextAt;
    final long minutesToNext;

    private CircuitStatusSnapshot(
        String circuitId,
        String circuitName,
        String municipality,
        boolean hasTransitions,
        boolean isPower,
        boolean hasUpcoming,
        long nextAt,
        long minutesToNext
    ) {
        this.circuitId = circuitId;
        this.circuitName = circuitName;
        this.municipality = municipality;
        this.hasTransitions = hasTransitions;
        this.isPower = isPower;
        this.hasUpcoming = hasUpcoming;
        this.nextAt = nextAt;
        this.minutesToNext = minutesToNext;
    }

    static CircuitStatusSnapshot read(Context context) {
        String circuitId = CircuitWidgetStore.circuitId(context);
        String circuitName = CircuitWidgetStore.circuitName(context);
        String municipality = CircuitWidgetStore.municipality(context);
        JSONArray transitions = CircuitWidgetStore.transitions(context);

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

        boolean hasUpcoming = nextAt != Long.MAX_VALUE;
        long minutesToNext = hasUpcoming
            ? Math.max(1L, (nextAt - now + 59_999L) / 60_000L)
            : 0L;

        return new CircuitStatusSnapshot(
            circuitId,
            circuitName,
            municipality,
            transitions.length() > 0,
            "power".equals(status),
            hasUpcoming,
            hasUpcoming ? nextAt : Long.MAX_VALUE,
            minutesToNext
        );
    }

    static String formatMinutes(long totalMinutes) {
        long days = totalMinutes / 1_440L;
        long hours = (totalMinutes % 1_440L) / 60L;
        long minutes = totalMinutes % 60L;

        if (days > 0) return days + " d " + hours + " h";
        if (hours > 0) return hours + " h " + minutes + " min";
        return minutes + " min";
    }
}
