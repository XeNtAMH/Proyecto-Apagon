import { registerPlugin } from '@capacitor/core';
import type { Circuit } from '../types';
import { isNativeApp } from './native';
import {
  buildWidgetSnapshot,
  type WidgetTransition,
} from './widgetSnapshot';

interface CircuitWidgetPlugin {
  setSnapshot(options: {
    circuitId: string;
    circuitName: string;
    municipality: string;
    updatedAt: string;
    persistentNotification: boolean;
    transitions: WidgetTransition[];
  }): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Puente con el plugin Android `CircuitWidget`. En la web no existe y las
 * llamadas se ignoran; el registro del plugin no lanza nada hasta que se usa.
 */
const CircuitWidget = registerPlugin<CircuitWidgetPlugin>('CircuitWidget');

/**
 * Envía al widget el circuito elegido y sus próximos cambios de estado.
 * Sin circuito seleccionado limpia el widget para no mostrar datos obsoletos.
 */
export async function syncAndroidWidget(
  circuit: Circuit | undefined,
  persistentNotification: boolean,
  now: Date = new Date(),
): Promise<void> {
  if (!isNativeApp()) return;

  if (!circuit) {
    await CircuitWidget.clear();
    return;
  }

  const snapshot = buildWidgetSnapshot(circuit, now);
  await CircuitWidget.setSnapshot({
    circuitId: snapshot.circuitId,
    circuitName: snapshot.circuitName,
    municipality: snapshot.municipality ?? '',
    updatedAt: new Date(snapshot.updatedAt).toISOString(),
    persistentNotification,
    transitions: snapshot.transitions,
  });
}
