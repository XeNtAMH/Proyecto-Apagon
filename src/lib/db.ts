import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Circuit, Device, PowerReport, UserSettings } from '../types';

interface RotationDB extends DBSchema {
  circuits: {
    key: string;
    value: Circuit;
  };
  devices: {
    key: string;
    value: Device;
  };
  settings: {
    key: string;
    value: UserSettings;
  };
  meta: {
    key: string;
    value: string;
  };
  reports: {
    key: string;
    value: PowerReport;
  };
}

const DB_NAME = 'rotacion-circuitos';
/** v2 añade el historial local de avisos «hay luz / se fue la luz». */
const DB_VERSION = 2;
const MAX_STORED_REPORTS = 200;
const SETTINGS_KEY = 'user-settings';
const LAST_UPDATE_KEY = 'last-schedule-update';
const DEMO_KEY = 'schedules-are-demo';

let dbPromise: Promise<IDBPDatabase<RotationDB>> | null = null;

function getDb(): Promise<IDBPDatabase<RotationDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RotationDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // Plan de migración explícito: cada versión crea solo lo que falta.
        if (oldVersion < 1) {
          if (!db.objectStoreNames.contains('circuits')) {
            db.createObjectStore('circuits', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('devices')) {
            db.createObjectStore('devices', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings');
          }
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta');
          }
        }
        if (oldVersion < 2 && !db.objectStoreNames.contains('reports')) {
          db.createObjectStore('reports', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllCircuits(): Promise<Circuit[]> {
  return (await getDb()).getAll('circuits');
}

export async function putCircuit(circuit: Circuit): Promise<void> {
  await (await getDb()).put('circuits', circuit);
}

export async function putCircuits(circuits: Circuit[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('circuits', 'readwrite');
  await Promise.all([
    ...circuits.map((circuit) => tx.store.put(circuit)),
    tx.done,
  ]);
}

export async function replaceCircuits(circuits: Circuit[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('circuits', 'readwrite');
  await tx.store.clear();
  await Promise.all([
    ...circuits.map((circuit) => tx.store.put(circuit)),
    tx.done,
  ]);
}

export async function deleteCircuitRecord(id: string): Promise<void> {
  await (await getDb()).delete('circuits', id);
}

export async function getAllDevices(): Promise<Device[]> {
  return (await getDb()).getAll('devices');
}

export async function putDevice(device: Device): Promise<void> {
  await (await getDb()).put('devices', device);
}

export async function deleteDeviceRecord(id: string): Promise<void> {
  await (await getDb()).delete('devices', id);
}

export async function getStoredSettings(): Promise<
  UserSettings | undefined
> {
  return (await getDb()).get('settings', SETTINGS_KEY);
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await (await getDb()).put('settings', settings, SETTINGS_KEY);
}

export async function getLastScheduleUpdate(): Promise<string | undefined> {
  return (await getDb()).get('meta', LAST_UPDATE_KEY);
}

export async function setLastScheduleUpdate(value: string): Promise<void> {
  await (await getDb()).put('meta', value, LAST_UPDATE_KEY);
}

export async function getStoredSchedulesAreDemo(): Promise<boolean | undefined> {
  const value = await (await getDb()).get('meta', DEMO_KEY);
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export async function setStoredSchedulesAreDemo(value: boolean): Promise<void> {
  await (await getDb()).put(
    'meta',
    value ? 'true' : 'false',
    DEMO_KEY,
  );
}

export async function getAllReports(): Promise<PowerReport[]> {
  const reports = await (await getDb()).getAll('reports');
  return reports.sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_STORED_REPORTS);
}

export async function putReport(report: PowerReport): Promise<void> {
  await (await getDb()).put('reports', report);
}

export async function deleteReportRecord(id: string): Promise<void> {
  await (await getDb()).delete('reports', id);
}

/**
 * Reemplaza circuitos, dispositivos, ajustes y metadatos en una única
 * transacción. Si algo falla, IndexedDB revierte todo el lote.
 */
export async function replaceAllData(data: {
  circuits: Circuit[];
  devices: Device[];
  settings: UserSettings;
  lastScheduleUpdate: string | null;
  schedulesAreDemo: boolean;
}): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ['circuits', 'devices', 'settings', 'meta'],
    'readwrite',
  );
  const circuits = tx.objectStore('circuits');
  const devices = tx.objectStore('devices');
  const settings = tx.objectStore('settings');
  const meta = tx.objectStore('meta');

  await circuits.clear();
  await devices.clear();

  await Promise.all([
    ...data.circuits.map((circuit) => circuits.put(circuit)),
    ...data.devices.map((device) => devices.put(device)),
    settings.put(data.settings, SETTINGS_KEY),
    data.lastScheduleUpdate
      ? meta.put(data.lastScheduleUpdate, LAST_UPDATE_KEY)
      : meta.delete(LAST_UPDATE_KEY),
    meta.put(
      data.schedulesAreDemo ? 'true' : 'false',
      DEMO_KEY,
    ),
    tx.done,
  ]);
}

/** Borra por completo la base local. Se usa desde el error boundary. */
export async function resetDatabase(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
  await deleteDB(DB_NAME);
}
