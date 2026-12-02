/**
 * Descarga los puntos de circuitos publicados en circuitos.masvoces.net.
 *
 * - Valida cada punto antes de aceptarlo.
 * - Falla si una provincia devuelve error o si el total cae bruscamente.
 * - No sobrescribe el archivo bueno hasta tener todos los datos validados.
 *
 * Uso: npm run geo:points
 *      npm run geo:points -- --allow-partial
 */
import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const targetPath = resolve(root, 'public/geo/circuits-points.json');
const BASE_URL = 'https://circuitos.masvoces.net/api/points';
const PROVINCE_IDS = Array.from({ length: 16 }, (_, index) => index + 1);
const MIN_RETENTION_RATIO = 0.8;
const allowPartial = process.argv.includes('--allow-partial');

function isValidPoint(value) {
  if (!value || typeof value !== 'object') return false;
  const { lat, lng } = value;
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function cleanPoint(point) {
  return {
    lat: point.lat,
    lng: point.lng,
    circuitId: String(point.visibleCircuitId ?? point.circuitId ?? '').trim(),
    circuitName: String(point.visibleCircuitName ?? point.circuitName ?? '').trim(),
    municipality: String(
      point.municipalityName ?? point.municipality ?? '',
    ).trim(),
    province: String(point.provinceName ?? point.province ?? '').trim(),
  };
}

async function previousCount() {
  try {
    const raw = JSON.parse(await readFile(targetPath, 'utf8'));
    return Array.isArray(raw) ? raw.length : 0;
  } catch {
    return 0;
  }
}

async function downloadProvince(id) {
  const url = `${BASE_URL}?province_id=${id}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || !Array.isArray(data.points)) {
      throw new Error('la respuesta no contiene "points"');
    }

    const points = [];
    for (const raw of data.points) {
      if (!isValidPoint(raw)) continue;
      const point = cleanPoint(raw);
      if (!point.circuitId || !point.circuitName) continue;
      points.push(point);
    }
    return points;
  } finally {
    clearTimeout(timer);
  }
}

const points = [];
const failures = [];

for (const id of PROVINCE_IDS) {
  try {
    process.stdout.write(`Provincia ${id}… `);
    const provincePoints = await downloadProvince(id);
    points.push(...provincePoints);
    console.log(`${provincePoints.length} puntos`);
  } catch (error) {
    failures.push({ id, message: error instanceof Error ? error.message : String(error) });
    console.log(`ERROR: ${failures.at(-1).message}`);
  }
}

if (failures.length > 0 && !allowPartial) {
  console.error(
    `\nFallaron ${failures.length} provincia(s). No se sobrescribe el archivo. ` +
      'Usa --allow-partial solo si sabes que la ausencia es temporal.',
  );
  process.exitCode = 1;
} else if (points.length === 0) {
  console.error('\nNo se descargó ningún punto válido. No se sobrescribe el archivo.');
  process.exitCode = 1;
} else {
  const previous = await previousCount();
  if (previous > 0 && points.length < previous * MIN_RETENTION_RATIO) {
    console.error(
      `\nSe descargaron ${points.length} puntos frente a ${previous}. ` +
        `La caída supera el ${Math.round((1 - MIN_RETENTION_RATIO) * 100)} %.`,
    );
    process.exitCode = 1;
  } else {
    const uniqueCircuits = new Set(points.map((point) => point.circuitId)).size;
    const uniqueProvinces = new Set(
      points.map((point) => point.province).filter(Boolean),
    ).size;
    const tmpPath = `${targetPath}.tmp`;
    await writeFile(tmpPath, JSON.stringify(points), 'utf8');
    await rename(tmpPath, targetPath);
    console.log(
      `\nGuardados ${points.length} puntos de ${uniqueCircuits} circuitos ` +
        `en ${uniqueProvinces} provincias (${targetPath})`,
    );
  }
}
