/**
 * Búsqueda de circuitos por nombre, municipio o provincia sobre los puntos
 * publicados. Es la alternativa al mapa: sirve sin conexión (los puntos ya
 * están en caché), con lector de pantalla y para quien conoce el nombre del
 * circuito.
 */
import { normalizeText } from './deviceSearch';
import { prefetchCircuitPoints, type CircuitPoint } from './circuitLookup';

export interface CircuitSearchMatch {
  circuitId: string;
  circuitName: string;
  municipality: string;
  province: string;
}

export interface CircuitSearchOptions {
  province?: string;
  municipality?: string;
  limit?: number;
}

/** Un circuito puede tener varios puntos; aquí solo interesa su identidad. */
export function uniqueCircuits(points: CircuitPoint[]): CircuitSearchMatch[] {
  const seen = new Set<string>();
  const circuits: CircuitSearchMatch[] = [];

  for (const point of points) {
    if (seen.has(point.circuitId)) continue;
    seen.add(point.circuitId);
    circuits.push({
      circuitId: point.circuitId,
      circuitName: point.circuitName,
      municipality: point.municipality,
      province: point.province,
    });
  }

  return circuits;
}

/** Provincias distintas, ordenadas alfabéticamente. */
export function listProvinces(points: CircuitPoint[]): string[] {
  const names = new Set<string>();
  for (const point of points) {
    if (point.province) names.add(point.province);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Municipios distintos, ordenados alfabéticamente. Si se indica una provincia,
 * solo devuelve los municipios de esa provincia.
 */
export function listMunicipalities(
  points: CircuitPoint[],
  province?: string,
): string[] {
  const wanted = province ? normalizeText(province) : '';
  const names = new Set<string>();
  for (const point of points) {
    if (!point.municipality) continue;
    if (wanted && normalizeText(point.province) !== wanted) continue;
    names.add(point.municipality);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'es'));
}

function scoreMatch(haystack: string, tokens: string[]): number {
  let score = 0;
  for (const token of tokens) {
    const variants =
      token.length > 4 && token.endsWith('s')
        ? [token, token.slice(0, -1)]
        : [token];

    let best = -1;
    for (const variant of variants) {
      if (haystack.startsWith(variant)) best = Math.max(best, 0);
      else if (haystack.includes(` ${variant}`)) best = Math.max(best, 1);
      else if (haystack.includes(variant)) best = Math.max(best, 2);
    }

    if (best === -1) return -1;
    score += best;
  }
  return score;
}

/**
 * Filtra y ordena circuitos por relevancia. La consulta se compara con
 * «nombre + municipio + provincia + ID» sin tildes ni mayúsculas. Con una
 * consulta vacía devuelve todos los circuitos de la provincia y municipio
 * elegidos.
 */
export function searchCircuits(
  points: CircuitPoint[],
  query: string,
  options: CircuitSearchOptions = {},
): CircuitSearchMatch[] {
  const limit = options.limit ?? 30;
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  const province = options.province
    ? normalizeText(options.province)
    : '';
  const municipality = options.municipality
    ? normalizeText(options.municipality)
    : '';

  const ranked: Array<CircuitSearchMatch & { score: number }> = [];

  // Se filtra por punto, no por circuito: un mismo circuito puede cubrir
  // varios municipios y así aparece al filtrar por cualquiera de ellos.
  const filteredPoints = points.filter((point) => {
    if (province && normalizeText(point.province) !== province) return false;
    if (municipality && normalizeText(point.municipality) !== municipality) {
      return false;
    }
    return true;
  });

  for (const circuit of uniqueCircuits(filteredPoints)) {
    const haystack = normalizeText(
      `${circuit.circuitName} ${circuit.municipality} ${circuit.province} ${circuit.circuitId}`,
    );
    const score = tokens.length > 0 ? scoreMatch(haystack, tokens) : 0;
    if (score === -1) continue;

    ranked.push({ ...circuit, score });
  }

  ranked.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.circuitName.localeCompare(b.circuitName, 'es');
  });

  return ranked.slice(0, limit).map(({ score: _score, ...circuit }) => circuit);
}

/** Carga los puntos una sola vez y ejecuta la búsqueda. */
export async function searchCircuitsRemote(
  query: string,
  options: CircuitSearchOptions = {},
): Promise<CircuitSearchMatch[]> {
  const points = await prefetchCircuitPoints();
  return searchCircuits(points, query, options);
}
