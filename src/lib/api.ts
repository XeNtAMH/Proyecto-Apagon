import {
  normalizeSchedulesUrl,
  parseOfficialSchedules,
  type OfficialSchedulesFile,
} from './validation';

const DEFAULT_TIMEOUT_MS = 7_000;

export interface SchedulesUrlOptions {
  /** URL elegida por el usuario en Ajustes; tiene prioridad sobre la compilada. */
  runtimeUrl?: string | null;
  /** URL definida con `VITE_SCHEDULES_URL` al compilar. */
  envUrl?: string;
  /** `import.meta.env.BASE_URL`, para resolver el JSON incluido. */
  baseUrl?: string;
  /** Origen de la página, para resolver el JSON incluido en tests y en la app. */
  origin?: string;
}

function requireSchedulesUrl(value: string, label: string): URL {
  const normalized = normalizeSchedulesUrl(value);
  if (!normalized) {
    throw new Error(
      `${label} no es válida. Debe ser una URL HTTPS (o localhost en desarrollo).`,
    );
  }
  return new URL(normalized);
}

/**
 * Resuelve la fuente de horarios con esta precedencia:
 * 1. La URL guardada por el usuario en Ajustes (funciona también en el APK).
 * 2. `VITE_SCHEDULES_URL`, fijada al compilar.
 * 3. El `schedules.json` empaquetado junto a la app.
 *
 * Se exige HTTPS salvo en localhost para no aceptar datos por un canal
 * inseguro. La función es pura para poder probarla sin navegador.
 */
export function buildSchedulesUrl(options: SchedulesUrlOptions): URL {
  const runtimeUrl = options.runtimeUrl?.trim();
  if (runtimeUrl) {
    return requireSchedulesUrl(runtimeUrl, 'La URL de horarios guardada');
  }

  const envUrl = options.envUrl?.trim();
  if (envUrl) {
    return requireSchedulesUrl(envUrl, 'La URL de horarios configurada');
  }

  return new URL(
    'schedules.json',
    new URL(options.baseUrl ?? './', options.origin ?? 'http://localhost'),
  );
}

function schedulesUrl(runtimeUrl?: string | null): URL {
  return buildSchedulesUrl({
    runtimeUrl,
    envUrl: import.meta.env.VITE_SCHEDULES_URL,
    baseUrl: import.meta.env.BASE_URL,
    origin: window.location.origin,
  });
}

export interface FetchSchedulesOptions {
  /** URL guardada en Ajustes; si falta se usan las demás fuentes. */
  url?: string | null;
  timeoutMs?: number;
}

/**
 * La respuesta puede venir de la caché Stale-While-Revalidate del Service
 * Worker. La app nunca espera esta llamada para pintar datos ya guardados.
 */
export async function fetchOfficialSchedules(
  options: FetchSchedulesOptions = {},
): Promise<OfficialSchedulesFile> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!navigator.onLine) {
    throw new Error('Sin conexión a internet.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = schedulesUrl(options.url);
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`No se pudieron descargar los horarios (${response.status}).`);
    }

    return parseOfficialSchedules(await response.json());
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('La descarga de horarios tardó demasiado.');
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}
