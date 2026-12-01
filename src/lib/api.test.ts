import { describe, expect, it } from 'vitest';
import { buildSchedulesUrl } from './api';

describe('buildSchedulesUrl', () => {
  it('da prioridad a la URL guardada por el usuario', () => {
    const url = buildSchedulesUrl({
      runtimeUrl: 'https://runtime.example/horarios.json',
      envUrl: 'https://build.example/horarios.json',
      baseUrl: '/',
      origin: 'https://app.example',
    });
    expect(url.href).toBe('https://runtime.example/horarios.json');
  });

  it('usa la URL compilada si no hay una guardada', () => {
    const url = buildSchedulesUrl({
      runtimeUrl: null,
      envUrl: 'https://build.example/horarios.json',
      baseUrl: '/',
      origin: 'https://app.example',
    });
    expect(url.href).toBe('https://build.example/horarios.json');
  });

  it('cae al JSON empaquetado cuando no hay fuente configurada', () => {
    const url = buildSchedulesUrl({
      baseUrl: '/',
      origin: 'https://app.example',
    });
    expect(url.href).toBe('https://app.example/schedules.json');
  });

  it('respeta la base de un despliegue en subdirectorio', () => {
    const url = buildSchedulesUrl({
      baseUrl: '/proyecto/',
      origin: 'https://app.example',
    });
    expect(url.href).toBe('https://app.example/proyecto/schedules.json');
  });

  it('rechaza una URL remota sin HTTPS', () => {
    expect(() =>
      buildSchedulesUrl({ runtimeUrl: 'http://ejemplo.com/horarios.json' }),
    ).toThrow(/HTTPS/);
    expect(() =>
      buildSchedulesUrl({ envUrl: 'http://ejemplo.com/horarios.json' }),
    ).toThrow(/HTTPS/);
  });

  it('permite HTTP en localhost para desarrollo', () => {
    const url = buildSchedulesUrl({
      runtimeUrl: 'http://localhost:4173/schedules.json',
    });
    expect(url.href).toBe('http://localhost:4173/schedules.json');
  });

  it('rechaza credenciales embebidas', () => {
    expect(() =>
      buildSchedulesUrl({
        runtimeUrl: 'https://usuario:clave@ejemplo.com/horarios.json',
      }),
    ).toThrow(/HTTPS/);
  });
});
