import { describe, expect, it } from 'vitest';
import type { CircuitPoint } from './circuitLookup';
import {
  listMunicipalities,
  searchCircuits,
  uniqueCircuits,
} from './circuitSearch';

const point = (
  circuitId: string,
  circuitName: string,
  municipality: string,
): CircuitPoint => ({
  circuitId,
  circuitName,
  municipality,
  lat: 23,
  lng: -82,
});

const points: CircuitPoint[] = [
  point('1233', 'PD 1081', 'Centro Habana'),
  point('1233', 'PD 1081', 'Centro Habana'),
  point('1242', 'PD 1082', 'Plaza de la Revolución'),
  point('1227', 'PD 1050', 'Diez de Octubre'),
  point('1300', 'Habana 500', 'Habana del Este'),
];

describe('uniqueCircuits', () => {
  it('elimina los puntos repetidos de un mismo circuito', () => {
    expect(uniqueCircuits(points)).toHaveLength(4);
  });
});

describe('listMunicipalities', () => {
  it('devuelve municipios únicos y ordenados', () => {
    expect(listMunicipalities(points)).toEqual([
      'Centro Habana',
      'Diez de Octubre',
      'Habana del Este',
      'Plaza de la Revolución',
    ]);
  });
});

describe('searchCircuits', () => {
  it('encuentra por nombre de circuito', () => {
    const results = searchCircuits(points, 'PD 1081');
    expect(results).toHaveLength(1);
    expect(results[0].circuitId).toBe('1233');
  });

  it('encuentra por ID de circuito', () => {
    const results = searchCircuits(points, '1233');
    expect(results.map((item) => item.circuitId)).toEqual(['1233']);
  });

  it('no distingue mayúsculas ni tildes', () => {
    expect(searchCircuits(points, 'revolucion')[0].circuitId).toBe('1242');
    expect(searchCircuits(points, 'REVOLUCIÓN')[0].circuitId).toBe('1242');
  });

  it('tolera plurales sencillos', () => {
    expect(searchCircuits(points, 'octubres')[0].circuitId).toBe('1227');
  });

  it('filtra por municipio exacto', () => {
    const results = searchCircuits(points, '', {
      municipality: 'Centro Habana',
    });
    expect(results.map((item) => item.circuitId)).toEqual(['1233']);
  });

  it('combina texto y municipio', () => {
    expect(
      searchCircuits(points, 'PD', { municipality: 'Diez de Octubre' }),
    ).toHaveLength(1);
  });

  it('devuelve una lista vacía si no hay coincidencias', () => {
    expect(searchCircuits(points, 'zzzz')).toEqual([]);
  });

  it('limita el número de resultados', () => {
    expect(searchCircuits(points, 'habana', { limit: 1 })).toHaveLength(1);
  });
});
