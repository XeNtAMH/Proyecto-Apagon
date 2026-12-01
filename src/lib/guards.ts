/**
 * Guardas y limpieza de datos compartidas por los validadores. Se centralizan
 * aquí para que `validation.ts` y `circuitLookup.ts` apliquen exactamente las
 * mismas reglas a los JSON importados.
 */

export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Recorta el texto y descarta cadenas vacías o demasiado largas. */
export function cleanText(
  value: unknown,
  maxLength = 200,
): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > maxLength) return null;
  return text;
}
