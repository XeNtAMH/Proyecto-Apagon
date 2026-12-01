import { describe, expect, it } from 'vitest';
import type { Circuit } from '../types';
import { createEmptyWeeklySchedule } from './schedule';
import { scheduleToText } from './scheduleShare';

function weeklyCircuit(): Circuit {
  const schedule = createEmptyWeeklySchedule();
  schedule.monday = [{ start: '02:00', end: '06:00' }];
  schedule.tuesday = [
    { start: '10:30', end: '14:00' },
    { start: '18:00', end: '22:00' },
  ];
  return {
    id: '1233',
    name: 'PD 1081',
    municipality: 'San Juan y Martinez',
    schedule,
  };
}

describe('compartir horario', () => {
  it('incluye el nombre, el municipio y solo los días con luz', () => {
    const text = scheduleToText(weeklyCircuit());

    expect(text).toContain('Horario de PD 1081');
    expect(text).toContain('San Juan y Martinez');
    expect(text).toContain('Lunes: 02:00–06:00');
    expect(text).toContain('Martes: 10:30–14:00, 18:00–22:00');
    expect(text).not.toContain('Miércoles');
    expect(text).toContain('Compartido desde Rotación de Circuitos');
  });

  it('representa un horario vacío como «sin horario», no como apagón', () => {
    const text = scheduleToText({
      id: 'x',
      name: 'Circuito nuevo',
      schedule: createEmptyWeeklySchedule(),
    });

    expect(text).toContain('Sin horario registrado.');
    expect(text).not.toContain('apagón');
  });

  it('admite horarios por fecha concreta', () => {
    const text = scheduleToText({
      id: 'x',
      name: 'Por fechas',
      schedule: [
        { date: '2026-12-01', intervals: [{ start: '08:00', end: '12:00' }] },
        { date: '2026-12-02', intervals: [] },
      ],
    });

    expect(text).toContain('08:00–12:00');
    expect(text).toContain('sin luz programada');
  });
});
