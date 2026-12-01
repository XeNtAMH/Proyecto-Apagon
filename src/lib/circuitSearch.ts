/**
 * Búsqueda de circuitos por nombre o municipio sobre los puntos publicados.
 * Es la alternativa al mapa: sirve sin conexión (los puntos ya están en
 * caché), con lector de pantalla y para quien conoce el nombre del circuito.
 */
import { normalizeText } from './deviceSearch';
import { prefetchCircuitPoints, type CircuitPoint } from './circuitLookup';

export interface CircuitSearchMatch {
  circuitId: string;
  circuitName: string;
  municipality: string;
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
    });
  }

  return circuits;
}

/** Municipios distintos, ordenados alfabéticamente. */
export function listMunicipalities(points: CircuitPoint[]): string[] {
  const names = new Set<string>();
  for (const point of points) {
    if (point.municipality) names.add(point.municipality);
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
 * «nombre + municipio + ID» sin tildes ni mayúsculas. Con una consulta vacía
 * devuelve todos los circuitos del municipio elegido.
 */
export function searchCircuits(
  points: CircuitPoint[],
  query: string,
  options: { municipality?: string; limit?: number } = {},
): CircuitSearchMatch[] {
  const limit = options.limit ?? 30;
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  const municipality = options.municipality
    ? normalizeText(options.municipality)
    : '';

  const ranked: Array<CircuitSearchMatch & { score: number }> = [];

  for (const circuit of uniqueCircuits(points)) {
    const municipalityText = normalizeText(circuit.municipality);
    if (municipality && municipalityText !== municipality) continue;

    const haystack = normalizeText(
      `${circuit.circuitName} ${circuit.municipality} ${circuit.circuitId}`,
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
  options: { municipality?: string; limit?: number } = {},
): Promise<CircuitSearchMatch[]> {
  const points = await prefetchCircuitPoints();
  return searchCircuits(points, query, options);
}
