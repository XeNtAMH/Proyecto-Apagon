export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** Intervalo de reloj local en formato HH:mm. */
export interface Interval {
  start: string;
  end: string;
}

/**
 * Cada día contiene ventanas CON LUZ. Una ventana que termina antes de su
 * inicio se interpreta como una continuación hasta el día siguiente.
 */
export type WeeklySchedule = Record<Weekday, Interval[]>;

/** Ventanas con luz para una fecha concreta (YYYY-MM-DD). */
export interface DateSchedule {
  date: string;
  intervals: Interval[];
}

export type CircuitSchedule = WeeklySchedule | DateSchedule[];

export type CircuitSource = 'official' | 'user' | 'placeholder';

/**
 * Copia del último horario oficial conocido. Se guarda cuando el usuario
 * edita un circuito oficial para poder ofrecer «Restaurar horario oficial».
 */
export interface OfficialCircuitSnapshot {
  schedule: CircuitSchedule;
  updatedAt?: string;
}

export interface Circuit {
  id: string;
  name: string;
  schedule: CircuitSchedule;
  /** Metadatos locales: distinguen datos oficiales de ediciones del usuario. */
  source?: CircuitSource;
  updatedAt?: string;
  /** Municipio del circuito, si se conoce (por ejemplo, al buscarlo en el mapa). */
  municipality?: string;
  officialSnapshot?: OfficialCircuitSnapshot;
}

export interface Device {
  id: string;
  name: string;
  capacityMah?: number;
  capacityWh?: number;
  chargerWatts: number;
  /** Rendimiento de carga, entre 0 y 1. Por defecto 0.85. */
  efficiency?: number;
  /**
   * Preset del catálogo del que se copiaron los valores. Es solo un metadato
   * de origen: los cálculos usan siempre los valores guardados en el Device.
   */
  presetId?: string;
}

export interface ChargeWindow {
  start: Date;
  end: Date;
  durationMin: number;
  estimatedChargePercent?: number;
}

export type Theme = 'light' | 'dark' | 'system';

export interface UserSettings {
  selectedCircuitId: string;
  notificationLeadMinutes: number;
  theme: Theme;
  notificationsEnabled: boolean;
  /**
   * Notificación fija de Android con el estado actual. Es independiente de los
   * recordatorios de apagón: se actualiza en cada cambio sin abrir la app.
   */
  persistentNotificationEnabled: boolean;
  activeDeviceId: string | null;
  /**
   * URL HTTPS opcional desde la que se descargan los horarios. Si es `null` se
   * usa `VITE_SCHEDULES_URL` (si se definió al compilar) o el JSON incluido.
   * Permite actualizar el APK sin publicar una versión nueva.
   */
  schedulesUrl: string | null;
}

/**
 * `unknown` significa «no hay horario registrado», no «no hay luz». La
 * interfaz debe distinguirlo para no presentar una ausencia de datos como un
 * hecho sobre el suministro eléctrico.
 */
export type PowerStatus = 'power' | 'outage' | 'unknown';

/**
 * Aviso local de «hay luz / se fue la luz». Sirve como historial personal de
 * cumplimiento del horario; no se envía a ningún servidor.
 */
export interface PowerReport {
  id: string;
  circuitId: string;
  status: 'on' | 'off';
  /** Fecha ISO del aviso. */
  at: string;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  selectedCircuitId: '',
  notificationLeadMinutes: 15,
  theme: 'system',
  notificationsEnabled: false,
  persistentNotificationEnabled: false,
  activeDeviceId: null,
  schedulesUrl: null,
};
