import { useEffect } from 'react';
import { syncAndroidWidget } from '../lib/androidWidget';
import { isNativeApp } from '../lib/native';
import type { Circuit } from '../types';

const RECHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Mantiene sincronizado el widget nativo de Android con el circuito elegido.
 * Las transiciones se envían con semanas de antelación; este efecto solo las
 * refresca al cambiar de circuito, editar horarios o volver a la app.
 */
export function useAndroidWidget(
  circuit: Circuit | undefined,
  ready: boolean,
  persistentNotification: boolean,
): void {
  useEffect(() => {
    if (!isNativeApp() || !ready) return;

    let disposed = false;
    let appStateListener: { remove: () => Promise<void> } | null = null;

    const sync = () => {
      if (disposed) return;
      void syncAndroidWidget(circuit, persistentNotification).catch(
        () => undefined,
      );
    };

    sync();
    const interval = window.setInterval(sync, RECHECK_INTERVAL_MS);

    void import('@capacitor/app')
      .then(async ({ App }) => {
        const listener = await App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) sync();
        });
        if (disposed) {
          void listener.remove();
        } else {
          appStateListener = listener;
        }
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      if (appStateListener) void appStateListener.remove();
    };
  }, [circuit, ready, persistentNotification]);
}
