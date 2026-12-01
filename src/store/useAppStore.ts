import { create } from 'zustand';
import { FALLBACK_SCHEDULES } from '../data/fallbackSchedules';
import { fetchOfficialSchedules } from '../lib/api';
import {
  deleteCircuitRecord,
  deleteDeviceRecord,
  deleteReportRecord,
  getAllCircuits,
  getAllDevices,
  getAllReports,
  getLastScheduleUpdate,
  getStoredSchedulesAreDemo,
  getStoredSettings,
  putCircuit,
  putCircuits,
  putDevice,
  putReport,
  replaceAllData,
  replaceCircuits,
  saveSettings,
  setLastScheduleUpdate,
  setStoredSchedulesAreDemo,
} from '../lib/db';
import { createId } from '../lib/id';
import { createEmptyWeeklySchedule } from '../lib/schedule';
import {
  parseUserSettings,
  type BackupBundle,
  type OfficialSchedulesFile,
} from '../lib/validation';
import {
  DEFAULT_USER_SETTINGS,
  type Circuit,
  type Device,
  type PowerReport,
  type UserSettings,
} from '../types';

type HydrationStatus = 'idle' | 'loading' | 'ready' | 'error';

const MAX_STORED_REPORTS = 200;

interface AppStore {
  hydration: HydrationStatus;
  hydrationError: string | null;
  circuits: Circuit[];
  devices: Device[];
  settings: UserSettings;
  reports: PowerReport[];
  lastScheduleUpdate: string | null;
  /** Los horarios publicados son de ejemplo, no datos reales verificados. */
  schedulesAreDemo: boolean;
  syncing: boolean;
  /** Última comprobación correcta de la fuente de horarios. */
  lastSyncAt: string | null;
  /** Mensaje del último fallo de descarga; se limpia al volver a comprobar. */
  lastSyncError: string | null;
  /** `true` si la última descarga aplicó datos nuevos; `false` si ya eran los últimos. */
  lastSyncUpdated: boolean | null;
  /** Hay un Service Worker nuevo esperando a que el usuario recargue. */
  updateAvailable: boolean;
  applyUpdate: (() => Promise<void>) | null;
  setUpdateReady: (apply: () => Promise<void>) => void;
  dismissUpdate: () => void;
  hydrate: () => Promise<void>;
  refreshSchedules: () => Promise<void>;
  selectCircuit: (id: string) => Promise<void>;
  createCircuit: () => Promise<Circuit>;
  saveCircuit: (circuit: Circuit) => Promise<void>;
  deleteCircuit: (id: string) => Promise<void>;
  restoreOfficialCircuit: (id: string) => Promise<boolean>;
  saveDevice: (device: Device) => Promise<void>;
  deleteDevice: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  /** Guarda el circuito obtenido por geolocalización o por el buscador. */
  selectLocatedCircuit: (choice: {
    circuitId: string;
    circuitName: string;
    municipality: string;
  }) => Promise<void>;
  importBackup: (bundle: BackupBundle) => Promise<void>;
  importOfficialSchedules: (file: OfficialSchedulesFile) => Promise<void>;
  createBackup: () => BackupBundle;
  /** Registra un aviso local de «hay luz» o «se fue la luz». */
  addPowerReport: (status: 'on' | 'off') => Promise<void>;
}

let hydrationPromise: Promise<void> | null = null;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Ocurrió un error inesperado.';
}

function isUserCircuit(circuit: Circuit): boolean {
  return circuit.source !== 'official';
}

function isEditedOfficialCircuit(circuit: Circuit): boolean {
  return circuit.source !== 'official' && circuit.source !== 'placeholder';
}

function normalizeSettings(
  rawSettings: UserSettings | undefined,
  circuits: Circuit[],
  devices: Device[],
): UserSettings {
  const parsed = parseUserSettings(rawSettings, DEFAULT_USER_SETTINGS);
  const selectedCircuitId = circuits.some(
    (circuit) => circuit.id === parsed.selectedCircuitId,
  )
    ? parsed.selectedCircuitId
    : (circuits[0]?.id ?? '');
  const activeDeviceId =
    parsed.activeDeviceId &&
    devices.some((device) => device.id === parsed.activeDeviceId)
      ? parsed.activeDeviceId
      : (devices[0]?.id ?? null);

  return {
    ...parsed,
    selectedCircuitId,
    activeDeviceId,
  };
}

function seedFromFile(file: OfficialSchedulesFile): Circuit[] {
  return file.circuits.map((circuit) => ({
    ...circuit,
    source: 'official',
    updatedAt: file.updatedAt,
  }));
}

function mergeOfficialCircuits(
  localCircuits: Circuit[],
  file: OfficialSchedulesFile,
): Circuit[] {
  const officialCircuits = seedFromFile(file);
  const officialById = new Map(
    officialCircuits.map((circuit) => [circuit.id, circuit]),
  );
  const merged: Circuit[] = [];
  const usedIds = new Set<string>();

  for (const local of localCircuits) {
    const official = officialById.get(local.id);

    if (isEditedOfficialCircuit(local)) {
      // Las ediciones reales del usuario se conservan, pero se refresca la
      // copia oficial para que «Restaurar horario oficial» use lo último.
      merged.push(
        official
          ? {
              ...local,
              officialSnapshot: {
                schedule: official.schedule,
                updatedAt: official.updatedAt,
              },
            }
          : local,
      );
      usedIds.add(local.id);
      continue;
    }

    // Los placeholders del mapa sí se reemplazan por datos oficiales.
    if (local.source === 'placeholder') {
      merged.push(official ?? local);
      usedIds.add(local.id);
    }
  }

  for (const official of officialCircuits) {
    if (!usedIds.has(official.id)) merged.push(official);
  }

  return merged;
}

export const useAppStore = create<AppStore>()((set, get) => ({
  hydration: 'idle',
  hydrationError: null,
  circuits: [],
  devices: [],
  settings: { ...DEFAULT_USER_SETTINGS },
  reports: [],
  lastScheduleUpdate: null,
  schedulesAreDemo: true,
  syncing: false,
  lastSyncAt: null,
  lastSyncError: null,
  lastSyncUpdated: null,
  updateAvailable: false,
  applyUpdate: null,

  setUpdateReady: (apply) => set({ updateAvailable: true, applyUpdate: apply }),
  dismissUpdate: () => set({ updateAvailable: false, applyUpdate: null }),

  hydrate: async () => {
    if (get().hydration === 'ready') return;
    if (hydrationPromise) return hydrationPromise;

    hydrationPromise = (async () => {
      set({ hydration: 'loading', hydrationError: null });

      try {
        const [storedCircuits, devices, storedSettings, storedLastUpdate, storedDemo, reports] =
          await Promise.all([
            getAllCircuits(),
            getAllDevices(),
            getStoredSettings(),
            getLastScheduleUpdate(),
            getStoredSchedulesAreDemo(),
            getAllReports(),
          ]);

        let circuits = storedCircuits;
        let lastUpdate = storedLastUpdate ?? null;
        let schedulesAreDemo = storedDemo ?? get().schedulesAreDemo;

        // Primer arranque sin datos: intenta red y, si falla, usa el respaldo local.
        if (circuits.length === 0) {
          const storedSource = parseUserSettings(
            storedSettings,
            DEFAULT_USER_SETTINGS,
          ).schedulesUrl;
          let scheduleFile = FALLBACK_SCHEDULES;
          try {
            scheduleFile = await fetchOfficialSchedules({
              url: storedSource,
            });
          } catch {
            scheduleFile = FALLBACK_SCHEDULES;
          }

          circuits = seedFromFile(scheduleFile);
          lastUpdate = scheduleFile.updatedAt;
          schedulesAreDemo = scheduleFile.demo;
          await putCircuits(circuits);
          await setLastScheduleUpdate(lastUpdate);
          await setStoredSchedulesAreDemo(schedulesAreDemo);
        }

        const settings = normalizeSettings(storedSettings, circuits, devices);
        await saveSettings(settings);

        set({
          circuits,
          devices,
          settings,
          reports,
          lastScheduleUpdate: lastUpdate,
          schedulesAreDemo,
          hydration: 'ready',
          hydrationError: null,
        });

        // Actualización en segundo plano: no bloquea el primer render.
        void get().refreshSchedules();
      } catch (error) {
        set({
          hydration: 'error',
          hydrationError: getErrorMessage(error),
        });
      } finally {
        hydrationPromise = null;
      }
    })();

    return hydrationPromise;
  },

  refreshSchedules: async () => {
    if (get().syncing || get().hydration !== 'ready') return;
    set({ syncing: true, lastSyncError: null });

    const checkedAt = new Date().toISOString();

    try {
      const remote = await fetchOfficialSchedules({
        url: get().settings.schedulesUrl,
      });
      const remoteTimestamp = Date.parse(remote.updatedAt);
      const currentTimestamp = get().lastScheduleUpdate
        ? Date.parse(get().lastScheduleUpdate as string)
        : Number.NaN;

      if (
        Number.isFinite(currentTimestamp) &&
        remoteTimestamp <= currentTimestamp
      ) {
        if (get().schedulesAreDemo !== remote.demo) {
          set({ schedulesAreDemo: remote.demo });
          await setStoredSchedulesAreDemo(remote.demo);
        }
        set({
          lastSyncAt: checkedAt,
          lastSyncUpdated: false,
          lastSyncError: null,
        });
        return;
      }

      const circuits = mergeOfficialCircuits(get().circuits, remote);
      const settings = normalizeSettings(
        get().settings,
        circuits,
        get().devices,
      );

      await replaceCircuits(circuits);
      await setLastScheduleUpdate(remote.updatedAt);
      await setStoredSchedulesAreDemo(remote.demo);
      await saveSettings(settings);

      set({
        circuits,
        settings,
        lastScheduleUpdate: remote.updatedAt,
        schedulesAreDemo: remote.demo,
        lastSyncAt: checkedAt,
        lastSyncUpdated: true,
        lastSyncError: null,
      });
    } catch (error) {
      // Sin conexión, CORS o caché fría: se conservan los datos de IndexedDB.
      set({
        lastSyncError: getErrorMessage(error),
        lastSyncUpdated: null,
      });
    } finally {
      set({ syncing: false });
    }
  },

  selectCircuit: async (id) => {
    const settings = {
      ...get().settings,
      selectedCircuitId: id,
    };
    await saveSettings(settings);
    set({ settings });
  },

  createCircuit: async () => {
    const existingNames = new Set(
      get().circuits.map((circuit) => circuit.name.toLowerCase()),
    );
    let name = 'Mi circuito';
    let index = 2;
    while (existingNames.has(name.toLowerCase())) {
      name = `Mi circuito ${index}`;
      index += 1;
    }

    const circuit: Circuit = {
      id: createId('circuit'),
      name,
      schedule: createEmptyWeeklySchedule(),
      source: 'user',
      updatedAt: new Date().toISOString(),
    };

    await putCircuit(circuit);
    const circuits = [...get().circuits, circuit];
    const settings = {
      ...get().settings,
      selectedCircuitId: circuit.id,
    };
    await saveSettings(settings);
    set({ circuits, settings });
    return circuit;
  },

  saveCircuit: async (circuit) => {
    const previous = get().circuits.find((item) => item.id === circuit.id);
    const saved: Circuit = {
      ...circuit,
      source: 'user',
      updatedAt: new Date().toISOString(),
    };

    // Al editar un circuito oficial se conserva una copia del original para
    // poder restaurarlo sin conexión.
    if (previous?.source === 'official') {
      saved.officialSnapshot = {
        schedule: previous.schedule,
        updatedAt: previous.updatedAt,
      };
    } else if (previous?.officialSnapshot) {
      saved.officialSnapshot = previous.officialSnapshot;
    }

    await putCircuit(saved);

    const exists = get().circuits.some((item) => item.id === saved.id);
    const circuits = exists
      ? get().circuits.map((item) => (item.id === saved.id ? saved : item))
      : [...get().circuits, saved];

    const settings = {
      ...get().settings,
      selectedCircuitId: settingsCircuitIdFallback(
        get().settings.selectedCircuitId,
        circuits,
      ),
    };
    await saveSettings(settings);
    set({ circuits, settings });
  },

  deleteCircuit: async (id) => {
    const circuit = get().circuits.find((item) => item.id === id);
    if (!circuit) return;
    if (!isUserCircuit(circuit)) {
      throw new Error(
        'Los circuitos oficiales no se eliminan. Puedes editarlos o crear uno propio.',
      );
    }

    await deleteCircuitRecord(id);
    const circuits = get().circuits.filter((item) => item.id !== id);
    const settings = {
      ...get().settings,
      selectedCircuitId: settingsCircuitIdFallback(
        get().settings.selectedCircuitId,
        circuits,
      ),
    };
    await saveSettings(settings);
    set({ circuits, settings });
  },

  restoreOfficialCircuit: async (id) => {
    const circuit = get().circuits.find((item) => item.id === id);
    if (!circuit?.officialSnapshot) return false;

    const restored: Circuit = {
      id: circuit.id,
      name: circuit.name,
      schedule: circuit.officialSnapshot.schedule,
      source: 'official',
      updatedAt:
        circuit.officialSnapshot.updatedAt ?? new Date().toISOString(),
      municipality: circuit.municipality,
    };

    await putCircuit(restored);
    const circuits = get().circuits.map((item) =>
      item.id === id ? restored : item,
    );
    const settings = {
      ...get().settings,
      selectedCircuitId: settingsCircuitIdFallback(
        get().settings.selectedCircuitId,
        circuits,
      ),
    };
    await saveSettings(settings);
    set({ circuits, settings });
    return true;
  },

  saveDevice: async (device) => {
    await putDevice(device);
    const exists = get().devices.some((item) => item.id === device.id);
    const devices = exists
      ? get().devices.map((item) => (item.id === device.id ? device : item))
      : [...get().devices, device];
    const settings = {
      ...get().settings,
      activeDeviceId: get().settings.activeDeviceId ?? device.id,
    };
    await saveSettings(settings);
    set({ devices, settings });
  },

  deleteDevice: async (id) => {
    await deleteDeviceRecord(id);
    const devices = get().devices.filter((item) => item.id !== id);
    const settings = {
      ...get().settings,
      activeDeviceId:
        get().settings.activeDeviceId === id
          ? (devices[0]?.id ?? null)
          : get().settings.activeDeviceId,
    };
    await saveSettings(settings);
    set({ devices, settings });
  },

  updateSettings: async (patch) => {
    const settings = parseUserSettings(
      { ...get().settings, ...patch },
      DEFAULT_USER_SETTINGS,
    );
    await saveSettings(settings);
    set({ settings });
  },

  selectLocatedCircuit: async ({ circuitId, circuitName, municipality }) => {
    let circuits = get().circuits;
    const existing = circuits.find((circuit) => circuit.id === circuitId);

    if (!existing) {
      // El horario oficial todavía puede no incluir este circuito. El registro
      // se marca como placeholder para que los datos oficiales lo reemplacen
      // cuando lleguen, sin confundirlo con una edición real del usuario.
      const circuit: Circuit = {
        id: circuitId,
        name: circuitName,
        schedule: createEmptyWeeklySchedule(),
        source: 'placeholder',
        municipality,
        updatedAt: new Date().toISOString(),
      };
      await putCircuit(circuit);
      circuits = [...circuits, circuit];
    } else if (existing.source === 'placeholder' && municipality) {
      const updated: Circuit = { ...existing, municipality };
      await putCircuit(updated);
      circuits = circuits.map((circuit) =>
        circuit.id === circuitId ? updated : circuit,
      );
    }

    const settings = {
      ...get().settings,
      selectedCircuitId: circuitId,
    };
    await saveSettings(settings);
    set({ circuits, settings });
  },

  importBackup: async (bundle) => {
    const settings = normalizeSettings(
      bundle.settings,
      bundle.circuits,
      bundle.devices,
    );
    const lastScheduleUpdate =
      bundle.lastScheduleUpdate ?? get().lastScheduleUpdate;
    const schedulesAreDemo =
      bundle.schedulesAreDemo ?? get().schedulesAreDemo;

    // Una sola transacción: si falla a mitad no quedan circuitos nuevos con
    // dispositivos viejos (ni al contrario).
    await replaceAllData({
      circuits: bundle.circuits,
      devices: bundle.devices,
      settings,
      lastScheduleUpdate,
      schedulesAreDemo,
    });

    set({
      circuits: bundle.circuits,
      devices: bundle.devices,
      settings,
      lastScheduleUpdate,
      schedulesAreDemo,
    });
  },

  importOfficialSchedules: async (file) => {
    const circuits = mergeOfficialCircuits(get().circuits, file);
    const settings = normalizeSettings(get().settings, circuits, get().devices);

    // Una sola transacción para circuitos, dispositivos, ajustes y metadatos.
    await replaceAllData({
      circuits,
      devices: get().devices,
      settings,
      lastScheduleUpdate: file.updatedAt,
      schedulesAreDemo: file.demo,
    });

    set({
      circuits,
      settings,
      lastScheduleUpdate: file.updatedAt,
      schedulesAreDemo: file.demo,
    });
  },

  createBackup: () => {
    const {
      circuits,
      devices,
      settings,
      lastScheduleUpdate,
      schedulesAreDemo,
    } = get();
    return {
      app: 'rotacion-circuitos',
      version: 1,
      exportedAt: new Date().toISOString(),
      circuits,
      devices,
      settings,
      lastScheduleUpdate,
      schedulesAreDemo,
    };
  },

  addPowerReport: async (status) => {
    const circuitId = get().settings.selectedCircuitId;
    if (!circuitId) {
      throw new Error('Selecciona un circuito antes de registrar el estado.');
    }

    const report: PowerReport = {
      id: createId('report'),
      circuitId,
      status,
      at: new Date().toISOString(),
    };

    await putReport(report);

    const all = [report, ...get().reports].sort((a, b) =>
      b.at.localeCompare(a.at),
    );
    const kept = all.slice(0, MAX_STORED_REPORTS);
    set({ reports: kept });

    // Se recorta el historial antiguo sin bloquear la interfaz.
    for (const old of all.slice(MAX_STORED_REPORTS)) {
      void deleteReportRecord(old.id);
    }
  },
}));

function settingsCircuitIdFallback(
  currentId: string,
  circuits: Circuit[],
): string {
  return circuits.some((circuit) => circuit.id === currentId)
    ? currentId
    : (circuits[0]?.id ?? '');
}
