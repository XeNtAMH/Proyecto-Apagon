/**
 * Límites compartidos por la interfaz y la validación. Mantener una sola
 * fuente evita que un respaldo acepte valores que el formulario no permite.
 */
export const MAX_LEAD_MINUTES = 1_440;
export const SCHEDULE_STALE_DAYS = 14;

/** Avisos encadenados que se programan en Android. */
export const MAX_NATIVE_OUTAGE_NOTIFICATIONS = 7;

/** Longitud máxima de la URL de horarios configurada desde Ajustes. */
export const MAX_SCHEDULES_URL_LENGTH = 2_048;

/** Límites defensivos para respaldos importados. */
export const MAX_BACKUP_CIRCUITS = 500;
export const MAX_BACKUP_DEVICES = 500;
export const MAX_OFFICIAL_CIRCUITS = 5_000;
export const MAX_INTERVALS_PER_DAY = 24;
export const MAX_DATE_ENTRIES = 366;
