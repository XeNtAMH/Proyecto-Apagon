package com.guevara.rotacioncircuitos;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente mínimo para que la PWA entregue al widget nativo el circuito elegido y
 * sus próximos cambios de estado. El widget se pinta solo con AlarmManager, sin
 * ejecutar JavaScript con la app cerrada.
 */
@CapacitorPlugin(name = "CircuitWidget")
public class CircuitWidgetPlugin extends Plugin {

    @PluginMethod
    public void setSnapshot(PluginCall call) {
        String circuitId = call.getString("circuitId", "");
        if (circuitId == null || circuitId.isEmpty()) {
            call.reject("Falta el identificador del circuito.");
            return;
        }

        String circuitName = call.getString("circuitName", "");
        String municipality = call.getString("municipality", "");
        String updatedAt = call.getString("updatedAt", "");
        boolean persistentNotification = Boolean.TRUE.equals(
            call.getBoolean("persistentNotification", false)
        );
        JSArray transitions = call.getArray("transitions");

        CircuitWidgetStore.save(
            getContext(),
            circuitId,
            circuitName == null ? "" : circuitName,
            municipality == null ? "" : municipality,
            updatedAt == null ? "" : updatedAt,
            persistentNotification,
            transitions == null ? new JSArray() : transitions
        );

        CircuitWidgetProvider.refreshAll(getContext());
        CircuitWidgetProvider.scheduleNextRefresh(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        CircuitWidgetStore.clear(getContext());
        CircuitWidgetProvider.refreshAll(getContext());
        CircuitWidgetProvider.cancelRefresh(getContext());
        CircuitNotification.cancel(getContext());
        call.resolve();
    }
}
