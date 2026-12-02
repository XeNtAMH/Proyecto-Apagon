import type { Circuit } from '../types';
import {
  getCurrentStatus,
  getNextChargeWindows,
  hasScheduleData,
} from './schedule';

export interface WidgetTransition {
  /** Marca de tiempo absoluta (epoch ms) del cambio de estado. */
  at: number;
  /** Estado que empieza en `at`. */
  status: 'power' | 'outage';
}

export interface WidgetSnapshot {
  circuitId: string;
  circuitName: string;
  municipality: string | null;
  /** Momento en que se generó la instantánea (epoch ms). */
  updatedAt: number;
  hasData: boolean;
  transitions: WidgetTransition[];
}

/**
 * El widget nativo no puede ejecutar JavaScript con la app cerrada, así que la
 * app le entrega por adelantado los próximos cambios de estado. Con ~31 días de
 * transiciones el widget sigue siendo correcto aunque no se abra la app durante
 * semanas; el sistema solo tiene que repintarlo en cada cambio.
 */
const WIDGET_LOOKAHEAD_WINDOWS = 400;
const MAX_TRANSITIONS = 240;

/**
 * Construye la lista de transiciones para el widget. La primera transición es
 * el estado actual, para que el nativo siempre tenga un punto de partida.
 */
export function buildWidgetSnapshot(
  circuit: Circuit,
  now: Date,
): WidgetSnapshot {
  const base = {
    circuitId: circuit.id,
    circuitName: circuit.name,
    municipality: circuit.municipality ?? null,
    updatedAt: now.getTime(),
  };

  if (!hasScheduleData(circuit.schedule)) {
    return { ...base, hasData: false, transitions: [] };
  }

  const nowMs = now.getTime();
  const transitions: WidgetTransition[] = [
    { at: nowMs, status: getCurrentStatus(circuit.schedule, now) as 'power' | 'outage' },
  ];

  for (const window of getNextChargeWindows(
    circuit.schedule,
    now,
    WIDGET_LOOKAHEAD_WINDOWS,
  )) {
    const start = window.start.getTime();
    const end = window.end.getTime();
    if (start > nowMs) transitions.push({ at: start, status: 'power' });
    if (end > nowMs) transitions.push({ at: end, status: 'outage' });
  }

  transitions.sort((a, b) => a.at - b.at);

  // Dos transiciones en el mismo milisegundo no aportan nada; se queda la última.
  const deduped: WidgetTransition[] = [];
  for (const transition of transitions) {
    const previous = deduped[deduped.length - 1];
    if (previous && previous.at === transition.at) {
      deduped[deduped.length - 1] = transition;
    } else {
      deduped.push(transition);
    }
  }

  return {
    ...base,
    hasData: true,
    transitions: deduped.slice(0, MAX_TRANSITIONS),
  };
}
