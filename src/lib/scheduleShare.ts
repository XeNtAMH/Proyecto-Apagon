import { WEEKDAYS, type Circuit, type Weekday } from '../types';
import { formatShortDate, parseDateKey } from './dates';

const DAY_LABELS: Record<Weekday, string> = {
  monday: 'Lunes',
  tuesday: 'Martes',
  wednesday: 'Miércoles',
  thursday: 'Jueves',
  friday: 'Viernes',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

function formatIntervals(intervals: { start: string; end: string }[]): string {
  return intervals.map((interval) => `${interval.start}–${interval.end}`).join(', ');
}

/**
 * Genera un texto plano con el horario de un circuito para compartirlo por
 * WhatsApp, Telegram o cualquier app de mensajería. No incluye datos
 * personales ni ubicación, solo el nombre del circuito y sus ventanas.
 */
export function scheduleToText(circuit: Circuit): string {
  const lines = [`Horario de ${circuit.name}`];

  if (circuit.municipality) {
    lines.push(circuit.municipality);
  }

  lines.push('');

  if (Array.isArray(circuit.schedule)) {
    if (circuit.schedule.length === 0) {
      lines.push('Sin horario registrado.');
    } else {
      for (const entry of circuit.schedule) {
        const parsed = parseDateKey(entry.date);
        const label = parsed ? formatShortDate(parsed) : entry.date;
        lines.push(
          `${label}: ${
            entry.intervals.length > 0
              ? formatIntervals(entry.intervals)
              : 'sin luz programada'
          }`,
        );
      }
    }
  } else {
    const weekly = circuit.schedule;
    const days = WEEKDAYS.map((day) => ({
      day,
      intervals: weekly[day] ?? [],
    })).filter(({ intervals }) => intervals.length > 0);

    if (days.length === 0) {
      lines.push('Sin horario registrado.');
    } else {
      for (const { day, intervals } of days) {
        lines.push(`${DAY_LABELS[day]}: ${formatIntervals(intervals)}`);
      }
    }
  }

  lines.push('');
  lines.push('Compartido desde Rotación de Circuitos');

  return lines.join('\n');
}

export type ShareResult = 'shared' | 'copied' | 'cancelled';

/**
 * Comparte el horario con la hoja nativa del sistema. Si no existe Web Share
 * (o falla), copia el texto al portapapeles. Si el usuario cancela, devuelve
 * `cancelled` sin tratarlo como error.
 */
export async function shareSchedule(circuit: Circuit): Promise<ShareResult> {
  const text = scheduleToText(circuit);
  const title = `Horario de ${circuit.name}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      // Si la hoja nativa falla, se intenta copiar al portapapeles.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      throw new Error(
        'No se pudo copiar el horario. Abre la app en primer plano o compártelo desde la hoja del sistema.',
      );
    }
  }

  throw new Error(
    'Tu dispositivo no permite compartir ni copiar el horario. Puedes exportar un respaldo desde Ajustes.',
  );
}
