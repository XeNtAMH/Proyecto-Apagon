import { describe, expect, it } from 'vitest';
import {
  DEVICE_CATEGORY_META,
  createUnknownDevice,
  getCategoryMeta,
  isUnknownDeviceId,
} from './deviceCategories';
import { DEVICE_CATEGORIES, getFallbackDevices } from './deviceCatalog';
import {
  brandCounts,
  buildSearchText,
  deviceDisplayName,
  groupByCategory,
  normalizeText,
  searchDevices,
  sortForBrowsing,
} from './deviceSearch';

const devices = getFallbackDevices();

describe('metadatos de categorías', () => {
  it('cubre todas las categorías del catálogo', () => {
    expect(DEVICE_CATEGORY_META.map((meta) => meta.id).sort()).toEqual(
      [...DEVICE_CATEGORIES].sort(),
    );
  });

  it('explica cada categoría en lenguaje llano', () => {
    for (const meta of DEVICE_CATEGORY_META) {
      expect(meta.label.length, meta.id).toBeGreaterThan(0);
      expect(meta.hint.length, meta.id).toBeGreaterThan(10);
      expect(meta.examples.length, meta.id).toBeGreaterThanOrEqual(2);
      expect(meta.aliases.length, meta.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('genera un equipo «No sé» conservador por categoría', () => {
    for (const meta of DEVICE_CATEGORY_META) {
      const device = createUnknownDevice(meta.id);
      expect(device.category).toBe(meta.id);
      expect(isUnknownDeviceId(device.id)).toBe(true);
      expect(device.batteryWh).toBeGreaterThan(0);
      expect(device.chargeWatts).toBeGreaterThan(0);
      expect(device.efficiency).toBeLessThanOrEqual(0.8);
      expect(device.confidence).toBe('low');
    }
  });

  it('rechaza IDs que no son «No sé»', () => {
    expect(isUnknownDeviceId(undefined)).toBe(false);
    expect(isUnknownDeviceId('apple-iphone-14')).toBe(false);
    expect(getCategoryMeta('fan').label).toBe('Abanico');
  });
});

describe('normalización y nombres', () => {
  it('quita tildes, mayúsculas y separadores de miles', () => {
    expect(normalizeText('  Batería PORTÁTIL 20.000 mAh ')).toBe(
      'bateria portatil 20000 mah',
    );
    expect(normalizeText('Ventilador 6"')).toBe('ventilador 6');
  });

  it('no repite «Genérico» en el nombre visible', () => {
    const generic = devices.find((device) => device.brand === 'Genérico');
    expect(generic).toBeDefined();
    expect(deviceDisplayName(generic!)).toBe(generic!.model);

    const branded = devices.find((device) => device.brand === 'Samsung');
    expect(deviceDisplayName(branded!)).toBe(
      `${branded!.brand} ${branded!.model}`,
    );
  });

  it('incluye los nombres coloquiales en el texto de búsqueda', () => {
    const fan = devices.find((device) => device.category === 'fan');
    expect(buildSearchText(fan!)).toContain('abanico');
  });
});

describe('búsqueda pensada para quien no conoce los equipos', () => {
  it('encuentra por marca y modelo', () => {
    const results = searchDevices(devices, 'samsung a03');
    expect(results.map((device) => device.id)).toContain('samsung-galaxy-a03s');
  });

  it('encuentra por el nombre de todos los días', () => {
    expect(searchDevices(devices, 'celular')[0]?.category).toBe('phone');
    expect(searchDevices(devices, 'abanico')[0]?.category).toBe('fan');
    expect(searchDevices(devices, 'bombillo')[0]?.category).toBe('lamp');
    expect(searchDevices(devices, 'no break')[0]?.category).toBe('ups');
    expect(searchDevices(devices, 'bocina')[0]?.category).toBe('other');
    expect(searchDevices(devices, 'nebulizador')[0]?.category).toBe('medical');
    expect(searchDevices(devices, 'taladro')[0]?.category).toBe('tool');
  });

  it('tolera plurales y tildes', () => {
    expect(searchDevices(devices, 'ABANICOS')[0]?.category).toBe('fan');
    expect(searchDevices(devices, 'lampara')[0]?.category).toBe('lamp');
  });

  it('entiende números con y sin separador de miles', () => {
    for (const query of ['20000', '20.000']) {
      const results = searchDevices(devices, query);
      expect(
        results.some((device) => device.category === 'powerbank'),
        query,
      ).toBe(true);
    }
  });

  it('respeta el filtro de categoría', () => {
    const results = searchDevices(devices, 'samsung', { category: 'tablet' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((device) => device.category === 'tablet')).toBe(true);
  });

  it('devuelve la lista ordenada y limitada si no hay texto', () => {
    const all = searchDevices(devices, '   ');
    expect(all).toHaveLength(devices.length);

    const limited = searchDevices(devices, '', { limit: 5 });
    expect(limited).toHaveLength(5);
  });

  it('prioriza la marca escrita sobre una coincidencia de categoría', () => {
    const results = searchDevices(devices, 'jbl');
    expect(results[0]?.brand).toBe('JBL');
  });

  it('no inventa resultados', () => {
    expect(searchDevices(devices, 'xyz-no-existe')).toHaveLength(0);
  });
});

describe('agrupación y marcas', () => {
  it('agrupa por categoría sin perder equipos', () => {
    const groups = groupByCategory(devices);
    const total = groups.reduce((sum, group) => sum + group.devices.length, 0);
    expect(total).toBe(devices.length);
    expect(groups.map((group) => group.category)).toContain('phone');
  });

  it('cuenta marcas de más a menos equipos', () => {
    const counts = brandCounts(devices);
    expect(counts[0]?.brand).toBe('Genérico');
    expect(counts[0]?.count).toBeGreaterThanOrEqual(counts[1]?.count ?? 0);
  });

  it('ordena las marcas conocidas primero al navegar', () => {
    const phones = devices.filter((device) => device.category === 'phone');
    expect(sortForBrowsing(phones)[0]?.brand).toBe('Samsung');
  });
});
