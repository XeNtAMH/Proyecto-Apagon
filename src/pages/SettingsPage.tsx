import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import type { PermissionState } from '@capacitor/core';
import { Icon, type IconName } from '../components/Icon';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { saveBackupFile } from '../lib/backupFile';
import { MAX_LEAD_MINUTES, SCHEDULE_STALE_DAYS } from '../lib/constants';
import { formatDateTime, toDateKey } from '../lib/dates';
import { isNativeApp } from '../lib/native';
import {
  checkExactAlarmPermission,
  checkNotificationPermission,
  notificationsSupported,
  requestExactAlarmPermission,
  requestNotificationPermission,
} from '../lib/notifications';
import {
  normalizeSchedulesUrl,
  parseBackupBundle,
  parseOfficialSchedules,
} from '../lib/validation';
import { useAppStore } from '../store/useAppStore';
import type { Theme } from '../types';

type Feedback = { type: 'error' | 'success'; message: string };

const THEME_OPTIONS: Array<{
  value: Theme;
  label: string;
  icon: IconName;
}> = [
  { value: 'light', label: 'Claro', icon: 'sun' },
  { value: 'dark', label: 'Oscuro', icon: 'moon' },
  { value: 'system', label: 'Sistema', icon: 'monitor' },
];

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'No se pudo completar la operación.';
}

function parseLeadMinutes(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed);
  if (rounded < 0 || rounded > MAX_LEAD_MINUTES) return null;
  return rounded;
}

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings);
  const lastScheduleUpdate = useAppStore(
    (state) => state.lastScheduleUpdate,
  );
  const schedulesAreDemo = useAppStore((state) => state.schedulesAreDemo);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const createBackup = useAppStore((state) => state.createBackup);
  const importBackup = useAppStore((state) => state.importBackup);
  const importOfficialSchedules = useAppStore(
    (state) => state.importOfficialSchedules,
  );
  const refreshSchedules = useAppStore((state) => state.refreshSchedules);
  const syncing = useAppStore((state) => state.syncing);
  const lastSyncAt = useAppStore((state) => state.lastSyncAt);
  const lastSyncError = useAppStore((state) => state.lastSyncError);
  const lastSyncUpdated = useAppStore((state) => state.lastSyncUpdated);
  const { canInstall, install } = useInstallPrompt();

  const [leadMinutes, setLeadMinutes] = useState(
    String(settings.notificationLeadMinutes),
  );
  const [schedulesUrlInput, setSchedulesUrlInput] = useState(
    settings.schedulesUrl ?? '',
  );
  const [permission, setPermission] = useState<NotificationPermission | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [exactAlarm, setExactAlarm] = useState<PermissionState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scheduleInputRef = useRef<HTMLInputElement>(null);
  const native = isNativeApp();

  useEffect(() => {
    setLeadMinutes(String(settings.notificationLeadMinutes));
  }, [settings.notificationLeadMinutes]);

  useEffect(() => {
    setSchedulesUrlInput(settings.schedulesUrl ?? '');
  }, [settings.schedulesUrl]);

  useEffect(() => {
    let active = true;
    const refreshPermission = () => {
      void checkNotificationPermission().then((value) => {
        if (active) setPermission(value);
      });
    };

    refreshPermission();
    window.addEventListener('focus', refreshPermission);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshPermission);
    };
  }, []);

  useEffect(() => {
    if (!native) return;
    let active = true;
    void checkExactAlarmPermission().then((value) => {
      if (active) setExactAlarm(value);
    });
    return () => {
      active = false;
    };
  }, [native]);

  const support = notificationsSupported();

  const handleNotificationToggle = async () => {
    if (busy) return;
    setFeedback(null);

    if (settings.notificationsEnabled) {
      setBusy(true);
      try {
        await updateSettings({ notificationsEnabled: false });
        setFeedback({
          type: 'success',
          message: 'Recordatorios de apagón desactivados.',
        });
      } catch (error) {
        setFeedback({ type: 'error', message: getErrorMessage(error) });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!support) {
      setFeedback({
        type: 'error',
        message: 'Este navegador no soporta notificaciones locales.',
      });
      return;
    }

    let currentPermission = await checkNotificationPermission();
    if (currentPermission === 'default') {
      try {
        currentPermission = await requestNotificationPermission();
      } catch (error) {
        setFeedback({ type: 'error', message: getErrorMessage(error) });
        return;
      }
    }

    setPermission(currentPermission);
    if (currentPermission !== 'granted') {
      setFeedback({
        type: 'error',
        message: native
          ? 'Permiso denegado. Actívalo desde los ajustes de Android para esta aplicación.'
          : 'Permiso denegado. Actívalo desde los ajustes del navegador para este sitio.',
      });
      return;
    }

    const parsedLead = parseLeadMinutes(leadMinutes);
    setBusy(true);
    try {
      await updateSettings({
        notificationsEnabled: true,
        notificationLeadMinutes: parsedLead ?? settings.notificationLeadMinutes,
      });
      setFeedback({
        type: 'success',
        message: 'Aviso local programado antes del próximo apagón.',
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handlePersistentNotificationToggle = async () => {
    if (busy || !native) return;
    setFeedback(null);

    if (settings.persistentNotificationEnabled) {
      setBusy(true);
      try {
        await updateSettings({ persistentNotificationEnabled: false });
        setFeedback({
          type: 'success',
          message: 'Notificación fija desactivada.',
        });
      } catch (error) {
        setFeedback({ type: 'error', message: getErrorMessage(error) });
      } finally {
        setBusy(false);
      }
      return;
    }

    let currentPermission = await checkNotificationPermission();
    if (currentPermission === 'default') {
      try {
        currentPermission = await requestNotificationPermission();
      } catch (error) {
        setFeedback({ type: 'error', message: getErrorMessage(error) });
        return;
      }
    }

    setPermission(currentPermission);
    if (currentPermission !== 'granted') {
      setFeedback({
        type: 'error',
        message:
          'Permiso denegado. Actívalo desde los ajustes de Android para esta aplicación.',
      });
      return;
    }

    setBusy(true);
    try {
      await updateSettings({ persistentNotificationEnabled: true });
      setFeedback({
        type: 'success',
        message: 'Notificación fija activada.',
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleExactAlarm = async () => {
    const status = await requestExactAlarmPermission();
    setExactAlarm(status);
    setFeedback(
      status === 'granted'
        ? {
            type: 'success',
            message: 'Alarmas exactas permitidas para esta aplicación.',
          }
        : {
            type: 'error',
            message:
              'El sistema no ha concedido las alarmas exactas. Los avisos pueden retrasarse.',
          },
    );
  };

  const handleSaveLead = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = parseLeadMinutes(leadMinutes);
    if (parsed === null) {
      setFeedback({
        type: 'error',
        message: `Usa un número de minutos entre 0 y ${MAX_LEAD_MINUTES}.`,
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await updateSettings({ notificationLeadMinutes: parsed });
      setFeedback({
        type: 'success',
        message: 'Tiempo de anticipación guardado.',
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const reportSyncResult = () => {
    const state = useAppStore.getState();
    if (state.lastSyncError) {
      setFeedback({
        type: 'error',
        message: `No se pudieron descargar los horarios: ${state.lastSyncError}`,
      });
      return;
    }

    setFeedback(
      state.lastSyncUpdated
        ? {
            type: 'success',
            message: 'Horarios actualizados a la versión publicada.',
          }
        : {
            type: 'success',
            message: 'Los horarios guardados ya eran los más recientes.',
          },
    );
  };

  const handleSaveSchedulesSource = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (busy || syncing) return;

    const trimmed = schedulesUrlInput.trim();
    const normalized = trimmed ? normalizeSchedulesUrl(trimmed) : null;
    if (trimmed && !normalized) {
      setFeedback({
        type: 'error',
        message:
          'La URL debe usar HTTPS y tener un formato válido. Solo se permite HTTP en localhost para desarrollo.',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await updateSettings({ schedulesUrl: normalized });
      setSchedulesUrlInput(normalized ?? '');
      await refreshSchedules();
      reportSyncResult();
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckSchedules = async () => {
    if (busy || syncing) return;
    setBusy(true);
    setFeedback(null);
    try {
      await refreshSchedules();
      reportSyncResult();
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleThemeChange = async (theme: Theme) => {
    if (theme === settings.theme) return;
    setFeedback(null);
    try {
      await updateSettings({ theme });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    }
  };

  const handleExport = async () => {
    try {
      const bundle = createBackup();
      await saveBackupFile(
        `rotacion-circuitos-${toDateKey(new Date())}.json`,
        JSON.stringify(bundle, null, 2),
      );
      setFeedback({
        type: 'success',
        message: native
          ? 'Respaldo JSON listo para guardar o compartir.'
          : 'Respaldo JSON descargado.',
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setFeedback(null);
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        message: 'El archivo es demasiado grande (máximo 2 MB).',
      });
      return;
    }

    try {
      const raw: unknown = JSON.parse(await file.text());
      const bundle = parseBackupBundle(raw);
      const confirmed = window.confirm(
        'Se exportará primero un respaldo de los datos actuales y después se importará el archivo. Se reemplazarán todos los circuitos y dispositivos guardados. ¿Continuar?',
      );
      if (!confirmed) return;

      setBusy(true);

      // Red de seguridad: el usuario siempre puede volver atrás si se equivoca
      // de archivo. Si el guardado falla, la importación no se bloquea.
      try {
        await saveBackupFile(
          `rotacion-circuitos-antes-de-importar-${toDateKey(new Date())}.json`,
          JSON.stringify(createBackup(), null, 2),
        );
      } catch {
        // En algunos navegadores el usuario puede cancelar la descarga.
      }

      await importBackup(bundle);
      setPermission(await checkNotificationPermission());
      setFeedback({
        type: 'success',
        message:
          'Respaldo importado correctamente. Se exportó una copia de los datos anteriores.',
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleImportSchedulesFile = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setFeedback(null);
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        message: 'El archivo de horarios es demasiado grande (máximo 5 MB).',
      });
      return;
    }

    try {
      const raw: unknown = JSON.parse(await file.text());
      const scheduleFile = parseOfficialSchedules(raw);
      const confirmed = window.confirm(
        `Se importarán ${scheduleFile.circuits.length} circuitos con fecha ${formatDateTime(
          scheduleFile.updatedAt,
        )}. Los circuitos oficiales se actualizarán y los que hayas editado conservarán tu copia. ¿Continuar?`,
      );
      if (!confirmed) return;

      setBusy(true);
      await importOfficialSchedules(scheduleFile);
      setFeedback({
        type: 'success',
        message: `Horarios importados: ${scheduleFile.circuits.length} circuitos · ${formatDateTime(
          scheduleFile.updatedAt,
        )}.`,
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleInstall = async () => {
    try {
      const accepted = await install();
      if (accepted) {
        setFeedback({
          type: 'success',
          message: 'Aplicación instalada.',
        });
      }
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    }
  };

  const permissionLabel = !support
    ? 'No disponible en este navegador'
    : permission === 'granted'
      ? 'Permitido'
      : permission === 'denied'
        ? native
          ? 'Bloqueado por el sistema'
          : 'Bloqueado por el navegador'
        : 'Pendiente de autorización';

  const notificationActive =
    settings.notificationsEnabled && permission === 'granted';

  const updateTimestamp = lastScheduleUpdate
    ? Date.parse(lastScheduleUpdate)
    : Number.NaN;
  const isStale =
    Number.isFinite(updateTimestamp) &&
    Date.now() - updateTimestamp > SCHEDULE_STALE_DAYS * 86_400_000;

  const lastCheckLabel = lastSyncAt
    ? formatDateTime(lastSyncAt)
    : 'todavía no se ha comprobado';
  const builtInSource =
    import.meta.env.VITE_SCHEDULES_URL?.trim() ||
    'horarios incluidos en la app';

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Preferencias</p>
        <h1>Ajustes</h1>
        <p>
          Controla los avisos, el tema visual y tus copias de seguridad. No hay
          cuentas ni servidores: tus datos viven en este dispositivo.
        </p>
      </header>

      {feedback && (
        <p className={`inline-message ${feedback.type}`} role="status">
          {feedback.message}
        </p>
      )}

      <section className="settings-card" aria-labelledby="theme-title">
        <div className="settings-heading">
          <h2 id="theme-title">Tema visual</h2>
          <p>Elige el contraste que mejor se lea en tu entorno.</p>
        </div>

        <div className="theme-options" role="group" aria-label="Tema visual">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              className={`theme-option${
                settings.theme === option.value ? ' is-selected' : ''
              }`}
              type="button"
              aria-pressed={settings.theme === option.value}
              onClick={() => handleThemeChange(option.value)}
            >
              <Icon name={option.icon} size={23} />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card" aria-labelledby="notifications-title">
        <div className="settings-heading">
          <h2 id="notifications-title">Avisos de apagón</h2>
          <p>
            Recibe recordatorios locales antes de que comiencen tus próximos
            apagones.
          </p>
        </div>

        <div className="switch-row">
          <div className="switch-copy">
            <strong>Activar recordatorio</strong>
            <span>
              {notificationActive
                ? `Activo: ${settings.notificationLeadMinutes} min antes.`
                : 'Desactivado.'}
            </span>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={handleNotificationToggle}
              disabled={busy || !support}
              aria-label="Activar recordatorio antes del apagón"
            />
            <span className="switch-track" aria-hidden="true" />
          </label>
        </div>

        <p className="permission-line">
          Permiso de notificaciones: <strong>{permissionLabel}</strong>
        </p>

        <form className="lead-form" onSubmit={handleSaveLead}>
          <label className="field">
            <span>Minutos de anticipación</span>
            <input
              type="number"
              min="0"
              max={MAX_LEAD_MINUTES}
              step="1"
              inputMode="numeric"
              value={leadMinutes}
              onChange={(event) => setLeadMinutes(event.target.value)}
            />
          </label>
          <button
            className="btn btn-quiet"
            type="submit"
            disabled={busy}
          >
            Guardar minutos
          </button>
        </form>

        <p className="hint">
          {native
            ? 'Se programan hasta 7 avisos de apagón en Android. Abre la app al menos una vez al día para mantener la tanda actualizada; el fabricante puede retrasar los avisos si la app está cerrada.'
            : 'Los avisos usan la API de notificaciones y el Service Worker. En la web solo se garantiza el aviso del próximo apagón y puede no dispararse con la app cerrada, así que ábrela al menos una vez al día.'}
        </p>

        {native && exactAlarm !== 'granted' && (
          <div className="exact-alarm-row">
            <p className="hint">
              Alarmas exactas:{' '}
              <strong>
                {exactAlarm === 'denied'
                  ? 'no permitidas'
                  : exactAlarm === 'prompt'
                    ? 'pendientes'
                    : 'sin comprobar'}
              </strong>
              . Sin este permiso el sistema puede retrasar los avisos varios
              minutos.
            </p>
            <button
              className="btn btn-quiet"
              type="button"
              onClick={handleExactAlarm}
              disabled={busy}
            >
              Permitir alarmas exactas
            </button>
          </div>
        )}

        {settings.notificationsEnabled && permission !== 'granted' && (
          <p className="inline-message warning">
            El recordatorio está marcado, pero el sistema no ha concedido el
            permiso. Actívalo en los ajustes de la aplicación.
          </p>
        )}
      </section>

      {native && (
        <section
          className="settings-card"
          aria-labelledby="persistent-notification-title"
        >
          <div className="settings-heading">
            <h2 id="persistent-notification-title">
              Estado en la barra de notificaciones
            </h2>
            <p>
              Mantén visible si hay luz y cuánto falta para el próximo cambio,
              sin abrir la app.
            </p>
          </div>

          <div className="switch-row">
            <div className="switch-copy">
              <strong>Notificación fija</strong>
              <span>
                {settings.persistentNotificationEnabled
                  ? 'Activa: se actualiza en cada cambio.'
                  : 'Desactivada.'}
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.persistentNotificationEnabled}
                onChange={handlePersistentNotificationToggle}
                disabled={busy || !support}
                aria-label="Mostrar una notificación fija con el estado del circuito"
              />
              <span className="switch-track" aria-hidden="true" />
            </label>
          </div>

          <p className="hint">
            Es una notificación permanente: no se puede deslizar. Se actualiza
            con alarmas del sistema, así que sin permiso de alarmas exactas
            puede retrasarse unos minutos.
          </p>

          {settings.persistentNotificationEnabled &&
            permission !== 'granted' && (
              <p className="inline-message warning">
                La notificación fija está marcada, pero el sistema no ha
                concedido el permiso. Actívalo en los ajustes de la aplicación.
              </p>
            )}
        </section>
      )}

      <section className="settings-card" aria-labelledby="source-title">
        <div className="settings-heading">
          <h2 id="source-title">Fuente de horarios</h2>
          <p>
            Por defecto se usan los horarios incluidos en la app. Si alguien
            publica un JSON actualizado, indica aquí su URL HTTPS para
            descargarlo sin reinstalar el APK.
          </p>
        </div>

        <form className="lead-form" onSubmit={handleSaveSchedulesSource}>
          <label className="field">
            <span>URL del JSON de horarios</span>
            <input
              type="url"
              value={schedulesUrlInput}
              onChange={(event) => setSchedulesUrlInput(event.target.value)}
              placeholder="https://ejemplo.com/horarios/schedules.json"
              autoComplete="off"
              spellCheck={false}
              disabled={busy || syncing}
            />
          </label>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={busy || syncing}
          >
            Guardar y comprobar
          </button>
        </form>

        <div className="backup-actions">
          <button
            className="btn btn-quiet btn-small"
            type="button"
            onClick={() => void handleCheckSchedules()}
            disabled={busy || syncing}
          >
            <Icon name="download" size={18} />
            {syncing ? 'Comprobando…' : 'Comprobar ahora'}
          </button>
        </div>

        <p className="data-note">
          Origen actual:{' '}
          <strong>{settings.schedulesUrl ?? builtInSource}</strong>. Última
          comprobación: {lastCheckLabel}.
        </p>

        <p className="hint">
          Deja el campo vacío para usar la fuente incluida o la definida al
          compilar. La URL debe permitir CORS y publicar una fecha{' '}
          <code>updatedAt</code> posterior a la guardada; si no, la app conserva
          los datos actuales. En Android, esta fuente sí se actualiza con red
          aunque el APK no cambie.
        </p>

        {lastSyncError && (
          <p className="inline-message warning" role="status">
            {lastSyncError}
          </p>
        )}

        {!lastSyncError && lastSyncUpdated !== null && (
          <p className="hint" role="status">
            {lastSyncUpdated
              ? 'La última comprobación aplicó horarios nuevos.'
              : 'La última comprobación confirmó que ya tienes los horarios más recientes.'}
          </p>
        )}
      </section>

      <section className="settings-card" aria-labelledby="backup-title">
        <div className="settings-heading">
          <h2 id="backup-title">Respaldo de datos</h2>
          <p>
            Exporta circuitos, dispositivos y preferencias a un archivo JSON.
            No se envía nada a internet.
          </p>
        </div>

        <div className="backup-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={handleExport}
            disabled={busy}
          >
            <Icon name="download" size={20} />
            Exportar JSON
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
          >
            <Icon name="upload" size={20} />
            Importar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            hidden
          />
        </div>

        <p className="data-note">
          Última actualización de horarios:{' '}
          {formatDateTime(lastScheduleUpdate)}.
          {schedulesAreDemo
            ? ' Ahora mismo son datos de ejemplo: si tu circuito no aparece, edítalo a mano o espera a una actualización real.'
            : isStale
              ? ` Los horarios tienen más de ${SCHEDULE_STALE_DAYS} días y pueden haber cambiado.`
              : ''}
        </p>

        <div className="schedule-import">
          <div>
            <strong>Horarios oficiales</strong>
            <p className="hint">
              Importa un JSON con el formato de horarios (versión 1, fecha y
              lista de circuitos). Se valida antes de guardar y los circuitos
              que hayas editado a mano se conservan.
            </p>
          </div>
          <button
            className="btn btn-quiet btn-small"
            type="button"
            onClick={() => scheduleInputRef.current?.click()}
            disabled={busy}
          >
            <Icon name="upload" size={18} />
            Importar horarios
          </button>
          <input
            ref={scheduleInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportSchedulesFile}
            hidden
          />
        </div>
      </section>

      {!native && (
        <section className="settings-card" aria-labelledby="install-title">
          <div className="settings-heading">
            <h2 id="install-title">Instalar aplicación</h2>
            <p>
              Instala la PWA para abrirla como una app y conservar el shell
              disponible sin conexión.
            </p>
          </div>

          {canInstall ? (
            <button
              className="btn btn-accent"
              type="button"
              onClick={handleInstall}
            >
              <Icon name="download" size={20} />
              Instalar en este dispositivo
            </button>
          ) : (
            <p className="hint">
              Si tu navegador lo permite, usa su menú y elige “Instalar
              aplicación” o “Añadir a pantalla de inicio”.
            </p>
          )}
        </section>
      )}

      <footer className="last-update">
        <Icon name="clock" size={15} />
        <span>
          Datos guardados localmente mediante IndexedDB. Versión{' '}
          {__APP_VERSION__}.
        </span>
      </footer>
    </div>
  );
}
