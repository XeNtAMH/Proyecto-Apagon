import { describe, expect, it } from 'vitest';
import {
  MAX_INTERVALS_PER_DAY,
  MAX_LEAD_MINUTES,
} from './constants';
import {
  parseBackupBundle,
  parseOfficialSchedules,
  parseSchedule,
  parseUserSettings,
} from './validation';

const validWeeklySchedule = {
  monday: [{ start: '08:00', end: '12:00' }],
  tuesday: [],
  wednesday: [],
  thursday: [],
  friday: [],
  saturday: [],
  sunday: [],
};

function validBundle(overrides: Record<string, unknown> = {}) {
  return {
    app: 'rotacion-circuitos',
    version: 1,
    exportedAt: '2026-11-30T10:00:00.000Z',
    circuits: [
      {
        id: '1233',
        name: 'PD 1081',
        schedule: validWeeklySchedule,
        source: 'official',
        municipality: 'Centro Habana',
      },
    ],
    devices: [],
    settings: {
      selectedCircuitId: '1233',
      notificationLeadMinutes: 15,
      theme: 'system',
      notificationsEnabled: false,
      activeDeviceId: null,
    },
    lastScheduleUpdate: '2026-11-30T10:00:00.000Z',
    ...overrides,
  };
}

describe('parseSchedule', () => {
  it('rechaza horas que no son texto en lugar de convertirlas', () => {
    expect(
      parseSchedule({ monday: [{ start: ['08:00'], end: '12:00' }] }),
    ).toBeNull();
    expect(parseSchedule({ monday: [{ start: 800, end: '12:00' }] })).toBeNull();
    expect(parseSchedule({ monday: [{ start: '08:00', end: null }] })).toBeNull();
  });

  it('rechaza horas fuera de rango', () => {
    expect(parseSchedule({ monday: [{ start: '24:00', end: '12:00' }] })).toBeNull();
    expect(parseSchedule({ monday: [{ start: '08:60', end: '12:00' }] })).toBeNull();
  });

  it('limita los intervalos por día', () => {
    const intervals = Array.from(
      { length: MAX_INTERVALS_PER_DAY + 1 },
      (_, index) => ({ start: '08:00', end: `0${index % 10}:00` }),
    );
    expect(parseSchedule({ monday: intervals })).toBeNull();
  });

  it('rechaza fechas duplicadas en un horario por fecha', () => {
    expect(
      parseSchedule([
        { date: '2026-11-30', intervals: [] },
        { date: '2026-11-30', intervals: [] },
      ]),
    ).toBeNull();
  });

  it('conserva municipio y copia oficial al importar', () => {
    const parsed = parseBackupBundle(validBundle());
    expect(parsed.circuits[0].municipality).toBe('Centro Habana');
    expect(parsed.circuits[0].source).toBe('official');
  });

  it('conserva la copia del horario oficial', () => {
    const bundle = validBundle({
      circuits: [
        {
          id: '1233',
          name: 'PD 1081',
          schedule: { ...validWeeklySchedule, monday: [] },
          source: 'user',
          officialSnapshot: {
            schedule: validWeeklySchedule,
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
        },
      ],
    });

    const parsed = parseBackupBundle(bundle);
    expect(parsed.circuits[0].officialSnapshot?.schedule).toEqual(
      validWeeklySchedule,
    );
  });
});

describe('parseBackupBundle', () => {
  it('rechaza un respaldo que no es de la app', () => {
    expect(() => parseBackupBundle({ ...validBundle(), app: 'otra' })).toThrow();
  });

  it('rechaza versiones no compatibles', () => {
    expect(() =>
      parseBackupBundle(validBundle({ version: 2 })),
    ).toThrow();
  });

  it('rechaza circuitos con IDs duplicados', () => {
    const circuit = validBundle().circuits[0];
    expect(() =>
      parseBackupBundle(validBundle({ circuits: [circuit, circuit] })),
    ).toThrow(/duplicados/);
  });

  it('rechaza dispositivos con IDs duplicados', () => {
    const device = {
      id: 'd1',
      name: 'Móvil',
      chargerWatts: 15,
    };
    expect(() =>
      parseBackupBundle(validBundle({ devices: [device, device] })),
    ).toThrow(/duplicados/);
  });

  it('rechaza un dispositivo sin cargador válido', () => {
    expect(() =>
      parseBackupBundle(
        validBundle({
          devices: [{ id: 'd1', name: 'Móvil', chargerWatts: 0 }],
        }),
      ),
    ).toThrow(/dispositivos inválidos/);
  });

  it('normaliza los minutos de anticipación al máximo compartido', () => {
    const parsed = parseBackupBundle(
      validBundle({
        settings: {
          ...validBundle().settings,
          notificationLeadMinutes: MAX_LEAD_MINUTES + 1,
        },
      }),
    );
    expect(parsed.settings.notificationLeadMinutes).toBe(MAX_LEAD_MINUTES);
  });

  it('conserva si los horarios del respaldo eran de ejemplo', () => {
    expect(
      parseBackupBundle(validBundle({ schedulesAreDemo: false }))
        .schedulesAreDemo,
    ).toBe(false);
    expect(
      parseBackupBundle(validBundle({ schedulesAreDemo: true }))
        .schedulesAreDemo,
    ).toBe(true);
  });
});

describe('parseUserSettings', () => {
  it('cae a los valores por defecto si recibe basura', () => {
    const settings = parseUserSettings('no soy un objeto');
    expect(settings.notificationLeadMinutes).toBe(15);
    expect(settings.theme).toBe('system');
  });

  it('ignora temas desconocidos', () => {
    const settings = parseUserSettings({ theme: 'neon' });
    expect(settings.theme).toBe('system');
  });

  it('normaliza la notificación fija de Android', () => {
    expect(
      parseUserSettings({ persistentNotificationEnabled: true })
        .persistentNotificationEnabled,
    ).toBe(true);
    expect(
      parseUserSettings({ persistentNotificationEnabled: 'sí' })
        .persistentNotificationEnabled,
    ).toBe(false);
    expect(parseUserSettings({}).persistentNotificationEnabled).toBe(false);
  });

  it('acepta una fuente HTTPS y elimina espacios sobrantes', () => {
    const settings = parseUserSettings({
      schedulesUrl: '  https://ejemplo.com/horarios.json  ',
    });
    expect(settings.schedulesUrl).toBe('https://ejemplo.com/horarios.json');
  });

  it('permite HTTP solo en localhost para desarrollo', () => {
    expect(
      parseUserSettings({ schedulesUrl: 'http://localhost:4173/schedules.json' })
        .schedulesUrl,
    ).toBe('http://localhost:4173/schedules.json');
    expect(
      parseUserSettings({ schedulesUrl: 'http://192.168.1.10/schedules.json' })
        .schedulesUrl,
    ).toBeNull();
  });

  it('rechaza HTTP remoto, credenciales y esquemas desconocidos', () => {
    expect(
      parseUserSettings({ schedulesUrl: 'http://ejemplo.com/horarios.json' })
        .schedulesUrl,
    ).toBeNull();
    expect(
      parseUserSettings({
        schedulesUrl: 'https://usuario:clave@ejemplo.com/horarios.json',
      }).schedulesUrl,
    ).toBeNull();
    expect(
      parseUserSettings({ schedulesUrl: 'file:///C:/horarios.json' })
        .schedulesUrl,
    ).toBeNull();
  });

  it('vaciar la URL vuelve a los horarios incluidos', () => {
    expect(parseUserSettings({ schedulesUrl: '' }).schedulesUrl).toBeNull();
    expect(parseUserSettings({ schedulesUrl: null }).schedulesUrl).toBeNull();
  });
});

describe('parseOfficialSchedules', () => {
  it('acepta el formato esperado y marca los datos de ejemplo', () => {
    const parsed = parseOfficialSchedules({
      version: 1,
      updatedAt: '2026-11-30T10:00:00.000Z',
      demo: true,
      circuits: [
        {
          id: '1233',
          name: 'PD 1081',
          municipality: 'Centro Habana',
          schedule: validWeeklySchedule,
        },
      ],
    });

    expect(parsed.demo).toBe(true);
    expect(parsed.circuits).toHaveLength(1);
    expect(parsed.circuits[0].municipality).toBe('Centro Habana');
  });

  it('rechaza archivos con circuitos duplicados', () => {
    const circuit = {
      id: '1233',
      name: 'PD 1081',
      schedule: validWeeklySchedule,
    };
    expect(() =>
      parseOfficialSchedules({
        version: 1,
        updatedAt: '2026-11-30T10:00:00.000Z',
        circuits: [circuit, circuit],
      }),
    ).toThrow(/duplicados/);
  });
});
