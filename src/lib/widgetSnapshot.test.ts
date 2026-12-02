import { describe, expect, it } from 'vitest';
import type { Circuit, CircuitSchedule } from '../types';
import { buildWidgetSnapshot } from './widgetSnapshot';

function circuit(schedule: CircuitSchedule): Circuit {
  return {
    id: 'c-1',
    name: 'Circuito de prueba',
    schedule,
  };
}

describe('buildWidgetSnapshot', () => {
  it('marca SIN DATOS cuando el horario está vacío', () => {
    const now = new Date(2026, 0, 5, 7, 0, 0);
    const snapshot = buildWidgetSnapshot(circuit([]), now);

    expect(snapshot.hasData).toBe(false);
    expect(snapshot.transitions).toEqual([]);
    expect(snapshot.circuitName).toBe('Circuito de prueba');
  });

  it('genera el estado actual y los cambios de un día con luz', () => {
    const now = new Date(2026, 0, 5, 7, 0, 0);
    const snapshot = buildWidgetSnapshot(
      circuit([
        {
          date: '2026-01-05',
          intervals: [{ start: '08:00', end: '10:00' }],
        },
      ]),
      now,
    );

    expect(snapshot.hasData).toBe(true);
    expect(snapshot.transitions).toEqual([
      { at: now.getTime(), status: 'outage' },
      { at: new Date(2026, 0, 5, 8, 0, 0).getTime(), status: 'power' },
      { at: new Date(2026, 0, 5, 10, 0, 0).getTime(), status: 'outage' },
    ]);
  });

  it('incluye ventanas que cruzan la medianoche', () => {
    const now = new Date(2026, 0, 5, 23, 0, 0);
    const snapshot = buildWidgetSnapshot(
      circuit([
        {
          date: '2026-01-05',
          intervals: [{ start: '22:00', end: '02:00' }],
        },
      ]),
      now,
    );

    expect(snapshot.transitions[0]).toEqual({
      at: now.getTime(),
      status: 'power',
    });
    expect(snapshot.transitions[1]).toEqual({
      at: new Date(2026, 0, 6, 2, 0, 0).getTime(),
      status: 'outage',
    });
  });

  it('ordena las transiciones y no repite la marca actual', () => {
    const now = new Date(2026, 0, 5, 9, 0, 0);
    const snapshot = buildWidgetSnapshot(
      circuit([
        {
          date: '2026-01-05',
          intervals: [
            { start: '08:00', end: '10:00' },
            { start: '12:00', end: '14:00' },
          ],
        },
      ]),
      now,
    );

    const times = snapshot.transitions.map((transition) => transition.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBe(times.length);
    expect(snapshot.transitions[0]).toEqual({
      at: now.getTime(),
      status: 'power',
    });
  });

  it('limita el número de transiciones enviadas al nativo', () => {
    const now = new Date(2026, 0, 5, 0, 0, 0);
    const snapshot = buildWidgetSnapshot(
      circuit({
        monday: [
          { start: '00:00', end: '01:00' },
          { start: '02:00', end: '03:00' },
          { start: '04:00', end: '05:00' },
        ],
        tuesday: [],
        wednesday: [],
        thursday: [],
        friday: [],
        saturday: [],
        sunday: [],
      }),
      now,
    );

    expect(snapshot.transitions.length).toBeLessThanOrEqual(240);
  });
});
