/**
 * Búsqueda del catálogo de equipos pensada para quien no conoce los nombres
 * técnicos: acepta «celular», «batería», «abanico», «bombillo», «no break»,
 * números sin separador de miles («20000») y no distingue mayúsculas ni tildes.
 */
import { getCategoryMeta } from './deviceCategories';
import type { CatalogDevice, DeviceCategory } from './deviceCatalog';

const POPULAR_BRANDS = [
  'samsung',
  'xiaomi',
  'apple',
  'tecno',
  'huawei',
  'motorola',
  'hp',
  'lenovo',
  'apc',
  'anker',
  'jbl',
  'ecoflow',
  'dewalt',
  'tp-link',
];

const CONFIDENCE_WEIGHT: Record<CatalogDevice['confidence'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** Minúsculas, sin tildes, sin signos y con «20.000» convertido en «20000». */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2')
    .replace(/[^a-z0-9+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto por el que se busca un equipo: marca, modelo y nombres coloquiales. */
export function buildSearchText(device: CatalogDevice): string {
  const meta = getCategoryMeta(device.category);
  return normalizeText(
    [device.brand, device.model, meta.label, meta.aliases.join(' ')].join(' '),
  );
}

/** Marca + modelo, sin repetir «Genérico». */
export function deviceDisplayName(device: CatalogDevice): string {
  const brand = device.brand.trim();
  if (!brand || normalizeText(brand) === 'generico') return device.model;
  return `${brand} ${device.model}`;
}

function tokens(query: string): string[] {
  return normalizeText(query).split(' ').filter(Boolean);
}

/** Variantes simples para tolerar plurales («abanicos» → «abanico»). */
function tokenVariants(token: string): string[] {
  if (token.length > 4 && token.endsWith('s')) {
    return [token, token.slice(0, -1)];
  }
  return [token];
}

function matchScore(haystack: string, token: string): number {
  for (const variant of tokenVariants(token)) {
    if (haystack.startsWith(variant)) return 0;
    if (haystack.includes(` ${variant}`)) return 1;
    if (haystack.includes(variant)) return 2;
  }
  return -1;
}

function brandRank(brand: string): number {
  const index = POPULAR_BRANDS.indexOf(normalizeText(brand));
  return index === -1 ? POPULAR_BRANDS.length : index;
}

export function sortForBrowsing(devices: CatalogDevice[]): CatalogDevice[] {
  return [...devices].sort((a, b) => {
    const brand = brandRank(a.brand) - brandRank(b.brand);
    if (brand !== 0) return brand;
    return (
      a.brand.localeCompare(b.brand, 'es') ||
      a.model.localeCompare(b.model, 'es', { numeric: true })
    );
  });
}

export interface SearchOptions {
  category?: DeviceCategory | null;
  limit?: number;
}

/**
 * Devuelve los equipos que coinciden con todos los términos escritos.
 * Primero los que coinciden por marca/modelo y después los que solo
 * coinciden por categoría (por ejemplo «batería» → power banks).
 */
export function searchDevices(
  devices: CatalogDevice[],
  query: string,
  options: SearchOptions = {},
): CatalogDevice[] {
  const pool = options.category
    ? devices.filter((device) => device.category === options.category)
    : devices;

  const words = tokens(query);
  if (words.length === 0) {
    const sorted = sortForBrowsing(pool);
    return typeof options.limit === 'number'
      ? sorted.slice(0, options.limit)
      : sorted;
  }

  const scored: Array<{ device: CatalogDevice; score: number }> = [];

  for (const device of pool) {
    const identity = normalizeText(`${device.brand} ${device.model}`);
    const full = buildSearchText(device);
    let score = 0;
    let matchesAll = true;
    let onlyCategory = true;

    for (const word of words) {
      const inIdentity = matchScore(identity, word);
      const inFull = inIdentity === -1 ? matchScore(full, word) : inIdentity;
      if (inFull === -1) {
        matchesAll = false;
        break;
      }
      score += inFull;
      if (inIdentity !== -1) onlyCategory = false;
    }

    if (!matchesAll) continue;
    if (onlyCategory) score += 6;
    score += CONFIDENCE_WEIGHT[device.confidence];
    scored.push({ device, score });
  }

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      brandRank(a.device.brand) - brandRank(b.device.brand) ||
      a.device.brand.localeCompare(b.device.brand, 'es') ||
      a.device.model.localeCompare(b.device.model, 'es', { numeric: true }),
  );

  const result = scored.map((item) => item.device);
  return typeof options.limit === 'number'
    ? result.slice(0, options.limit)
    : result;
}

export interface CategoryGroup {
  category: DeviceCategory;
  label: string;
  devices: CatalogDevice[];
}

/** Agrupa resultados por categoría respetando el orden del catálogo. */
export function groupByCategory(devices: CatalogDevice[]): CategoryGroup[] {
  const groups = new Map<DeviceCategory, CatalogDevice[]>();
  for (const device of devices) {
    const list = groups.get(device.category);
    if (list) list.push(device);
    else groups.set(device.category, [device]);
  }

  return [...groups.entries()].map(([category, items]) => ({
    category,
    label: getCategoryMeta(category).label,
    devices: items,
  }));
}

/** Marcas presentes en una lista, de más a menos equipos. */
export function brandCounts(
  devices: CatalogDevice[],
): Array<{ brand: string; count: number }> {
  const counts = new Map<string, number>();
  for (const device of devices) {
    const brand = device.brand.trim();
    if (!brand) continue;
    counts.set(brand, (counts.get(brand) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([brand, count]) => ({ brand, count }))
    .sort(
      (a, b) =>
        b.count - a.count || a.brand.localeCompare(b.brand, 'es'),
    );
}
