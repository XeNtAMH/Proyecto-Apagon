import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCircuitPoints } from '../lib/circuitLookup';
import { parseOfficialSchedules } from '../lib/validation';
import { FALLBACK_SCHEDULES } from './fallbackSchedules';

async function readJson(relativePath: string): Promise<unknown> {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return JSON.parse(await readFile(path, 'utf8'));
}

describe('coherencia de los datos publicados', () => {
  it('los circuitos de schedules.json existen en circuits-points.json', async () => {
    const schedules = parseOfficialSchedules(
      await readJson('public/schedules.json'),
    );
    const points = parseCircuitPoints(
      await readJson('public/geo/circuits-points.json'),
    );
    const pointIds = new Set(points.map((point) => point.circuitId));

    expect(schedules.circuits.length).toBeGreaterThan(0);
    for (const circuit of schedules.circuits) {
      expect(
        pointIds.has(circuit.id),
        `El circuito ${circuit.id} (${circuit.name}) no aparece en el mapa`,
      ).toBe(true);
    }

    // Los nombres deben coincidir con el punto publicado para no confundir al
    // usuario cuando pase del buscador al mapa.
    for (const circuit of schedules.circuits) {
      const match = points.find((point) => point.circuitId === circuit.id);
      expect(match?.circuitName).toBe(circuit.name);
    }
  });

  it('los datos de ejemplo se marcan explícitamente', async () => {
    const schedules = parseOfficialSchedules(
      await readJson('public/schedules.json'),
    );
    expect(schedules.demo).toBe(true);
  });

  it('no hay circuitos repetidos en schedules.json', async () => {
    const schedules = parseOfficialSchedules(
      await readJson('public/schedules.json'),
    );
    const ids = schedules.circuits.map((circuit) => circuit.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('el respaldo para el primer arranque coincide con schedules.json', async () => {
    // Si se edita uno y no el otro, un dispositivo sin red recibe horarios
    // distintos de los publicados. Este test obliga a mantenerlos sincronizados.
    const published = parseOfficialSchedules(
      await readJson('public/schedules.json'),
    );
    const fallback = parseOfficialSchedules(FALLBACK_SCHEDULES);
    expect(fallback).toEqual(published);
  });
});
