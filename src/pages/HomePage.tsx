import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useNow } from '../hooks/useNow';
import { SCHEDULE_STALE_DAYS } from '../lib/constants';
import {
  formatDateTime,
  formatDayLabel,
  formatDuration,
  formatTime,
  toDateKey,
} from '../lib/dates';
import { notificationsSupported } from '../lib/notifications';
import { buildChargePlan } from '../lib/chargePlan';
import {
  estimateChargePercent,
  formatCountdown,
  getCurrentStatus,
  getNextChargeWindows,
  getNextOutage,
} from '../lib/schedule';
import { useAppStore } from '../store/useAppStore';
import type { Device } from '../types';

function formatWindowRange(
  start: Date,
  end: Date,
  now: Date,
): string {
  const sameDay = toDateKey(start) === toDateKey(end);
  if (sameDay) return `${formatTime(start)} — ${formatTime(end)}`;
  return `${formatTime(start)} — ${formatDayLabel(end, now)} ${formatTime(end)}`;
}

function estimateForWindow(
  device: Device | undefined,
  durationMin: number,
): number | null {
  if (!device) return null;
  return estimateChargePercent(device, durationMin);
}

export function HomePage() {
  const circuits = useAppStore((state) => state.circuits);
  const devices = useAppStore((state) => state.devices);
  const settings = useAppStore((state) => state.settings);
  const lastScheduleUpdate = useAppStore(
    (state) => state.lastScheduleUpdate,
  );
  const schedulesAreDemo = useAppStore((state) => state.schedulesAreDemo);
  const reports = useAppStore((state) => state.reports);
  const addPowerReport = useAppStore((state) => state.addPowerReport);
  const [reporting, setReporting] = useState(false);
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const now = useNow(1000);

  const selectedCircuit = circuits.find(
    (circuit) => circuit.id === settings.selectedCircuitId,
  );
  const activeDevice = devices.find(
    (device) => device.id === settings.activeDeviceId,
  );

  // El estado y las ventanas solo cambian al pasar de minuto. La cuenta
  // regresiva sí necesita el reloj de cada segundo, pero no vuelve a recorrer
  // ~64 días de horario en cada tick.
  const minuteKey = Math.floor(now.getTime() / 60_000);
  const nowMinute = useMemo(() => new Date(minuteKey * 60_000), [minuteKey]);
  const status = useMemo(
    () =>
      selectedCircuit
        ? getCurrentStatus(selectedCircuit.schedule, nowMinute)
        : ('unknown' as const),
    [selectedCircuit, nowMinute],
  );
  const windows = useMemo(
    () =>
      selectedCircuit
        ? getNextChargeWindows(selectedCircuit.schedule, nowMinute, 4)
        : [],
    [selectedCircuit, nowMinute],
  );
  const nextOutage = useMemo(
    () =>
      selectedCircuit
        ? getNextOutage(selectedCircuit.schedule, nowMinute)
        : null,
    [selectedCircuit, nowMinute],
  );
  const chargePlan = useMemo(() => {
    const window = windows[0];
    if (!window || devices.length < 2) return null;
    const active =
      window.start.getTime() <= nowMinute.getTime() &&
      nowMinute.getTime() < window.end.getTime();
    const availableMinutes = active
      ? Math.max(
          1,
          Math.ceil((window.end.getTime() - nowMinute.getTime()) / 60_000),
        )
      : window.durationMin;
    return buildChargePlan(devices, availableMinutes);
  }, [windows, devices, nowMinute]);

  if (!selectedCircuit) {
    return (
      <section className="page">
        <div className="empty-state">
          <span className="empty-icon">
            <Icon name="calendar" size={32} />
          </span>
          <h1>Sin circuito activo</h1>
          <p>Crea tu primer circuito y registra las horas con luz.</p>
          <a className="btn btn-primary" href="#/circuito">
            <Icon name="plus" size={20} />
            Crear circuito
          </a>
        </div>
      </section>
    );
  }

  const primaryWindow = windows[0];
  const isActive =
    primaryWindow !== undefined &&
    primaryWindow.start.getTime() <= now.getTime() &&
    now.getTime() < primaryWindow.end.getTime();
  const upcomingWindows = windows.slice(1, 4);

  const countdownTarget = primaryWindow
    ? isActive
      ? primaryWindow.end
      : primaryWindow.start
    : null;
  const countdown = countdownTarget
    ? formatCountdown(countdownTarget.getTime() - now.getTime())
    : '--';

  const activeEstimate =
    primaryWindow && activeDevice
      ? estimateForWindow(
          activeDevice,
          isActive
            ? Math.max(
                1,
                Math.ceil(
                  (primaryWindow.end.getTime() - now.getTime()) / 60_000,
                ),
              )
            : primaryWindow.durationMin,
        )
      : null;

  let statusContext = 'No hay ventanas de carga registradas en el horizonte.';
  if (status === 'unknown') {
    statusContext =
      'Añade las horas con luz de tu circuito o espera a la próxima actualización.';
  } else if (primaryWindow && status === 'outage') {
    statusContext = `La energía está prevista para las ${formatTime(
      primaryWindow.start,
    )}.`;
  } else if (primaryWindow && status === 'power') {
    statusContext = nextOutage
      ? `El próximo apagón está previsto para las ${formatTime(
          nextOutage.start,
        )}.`
      : 'No hay otro apagón registrado en el horizonte.';
  }

  const updateTimestamp = lastScheduleUpdate
    ? Date.parse(lastScheduleUpdate)
    : Number.NaN;
  const staleDays = Number.isFinite(updateTimestamp)
    ? Math.floor((now.getTime() - updateTimestamp) / 86_400_000)
    : null;
  const scheduleIsStale =
    !schedulesAreDemo &&
    staleDays !== null &&
    staleDays > SCHEDULE_STALE_DAYS;

  const circuitReports = reports.filter(
    (report) => report.circuitId === selectedCircuit.id,
  );
  const weekAgo = nowMinute.getTime() - 7 * 86_400_000;
  const weekReports = circuitReports.filter(
    (report) => Date.parse(report.at) >= weekAgo,
  );
  const weekOn = weekReports.filter((report) => report.status === 'on').length;
  const lastReport = circuitReports[0];

  let lastStatusMatch: 'match' | 'mismatch' | 'unknown' | null = null;
  if (lastReport) {
    const expected = getCurrentStatus(
      selectedCircuit.schedule,
      new Date(lastReport.at),
    );
    lastStatusMatch =
      expected === 'unknown'
        ? 'unknown'
        : (expected === 'power' && lastReport.status === 'on') ||
            (expected === 'outage' && lastReport.status === 'off')
          ? 'match'
          : 'mismatch';
  }
  const reportSummary = {
    lastReport,
    weekOn,
    weekOff: weekReports.length - weekOn,
    lastStatusMatch,
  };

  const handlePowerReport = async (status: 'on' | 'off') => {
    setReporting(true);
    setReportMessage(null);
    try {
      await addPowerReport(status);
      setReportMessage(
        status === 'on'
          ? 'Registrado: hay luz.'
          : 'Registrado: se fue la luz.',
      );
    } catch (error) {
      setReportMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar el aviso.',
      );
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="page home-page">
      <header className="home-header">
        <div className="home-title-block">
          <p className="eyebrow">Circuito activo</p>
          <h1>{selectedCircuit.name}</h1>
        </div>
        <a
          className="btn btn-quiet btn-compact"
          href="#/circuito"
          aria-label="Cambiar o editar circuito"
        >
          <Icon name="calendar" size={19} />
          Cambiar
        </a>
      </header>

      {scheduleIsStale && (
        <a className="notice-card notice-warning" href="#/ajustes">
          <span className="notice-icon">
            <Icon name="clock" size={22} />
          </span>
          <span className="notice-copy">
            <strong>Horarios de hace {staleDays} días</strong>
            <span>
              Pueden haber cambiado. Comprueba si hay una actualización
              disponible.
            </span>
          </span>
          <Icon name="arrow-right" size={20} />
        </a>
      )}

      <section
        className={`status-card status-${status}`}
        role="status"
        aria-live="polite"
      >
        <span className="status-icon">
          <Icon
            name={
              status === 'power'
                ? 'bolt'
                : status === 'outage'
                  ? 'plug'
                  : 'calendar'
            }
            size={31}
          />
        </span>
        <div className="status-copy">
          <p className="status-label">
            {status === 'power'
              ? 'CON LUZ'
              : status === 'outage'
                ? 'SIN LUZ'
                : 'SIN DATOS'}
          </p>
          <p className="status-description">
            {status === 'power'
              ? 'Hay energía en este momento.'
              : status === 'outage'
                ? 'Sin energía según el horario registrado.'
                : `Aún no tenemos el horario de ${selectedCircuit.name}.`}
          </p>
          <p className="status-context">{statusContext}</p>
          {status === 'unknown' && (
            <a className="status-link" href="#/circuito">
              Editar horario
              <Icon name="arrow-right" size={16} />
            </a>
          )}
        </div>
      </section>

      <section className="report-card" aria-labelledby="report-title">
        <div className="section-heading">
          <h2 id="report-title">¿Hay luz ahora?</h2>
          <span className="section-count">{reportSummary.weekOn + reportSummary.weekOff}</span>
        </div>
        <p className="report-copy">
          Marca lo que ves para llevar tu propio historial. No se envía a
          internet y sirve para comparar la realidad con el horario.
        </p>
        <div className="report-actions">
          <button
            className="btn btn-quiet btn-small"
            type="button"
            onClick={() => void handlePowerReport('on')}
            disabled={reporting}
          >
            <Icon name="bolt" size={17} />
            Hay luz
          </button>
          <button
            className="btn btn-quiet btn-small"
            type="button"
            onClick={() => void handlePowerReport('off')}
            disabled={reporting}
          >
            <Icon name="plug" size={17} />
            Se fue la luz
          </button>
        </div>
        {reportMessage && (
          <p className="report-feedback" role="status">
            {reportMessage}
          </p>
        )}
        {reportSummary.lastReport && (
          <div className="report-last">
            <p>
              Último aviso:{' '}
              <strong>
                {reportSummary.lastReport.status === 'on'
                  ? 'había luz'
                  : 'no había luz'}
              </strong>{' '}
              · {formatDateTime(reportSummary.lastReport.at)}
            </p>
            <p className="hint">
              {reportSummary.lastStatusMatch === 'match'
                ? 'Coincide con el horario registrado.'
                : reportSummary.lastStatusMatch === 'mismatch'
                  ? 'No coincide con el horario registrado: puede haber un cambio.'
                  : 'El horario no tenía datos en ese momento, así que no se puede comparar.'}
            </p>
          </div>
        )}
        <p className="report-stats">
          Últimos 7 días: {reportSummary.weekOn} con luz ·{' '}
          {reportSummary.weekOff} sin luz.
        </p>
      </section>

      {primaryWindow ? (
        <section
          className={`hero-card ${isActive ? 'hero-power' : 'hero-outage'}`}
          aria-labelledby="charge-window-title"
        >
          <div className="hero-head">
            <p className="eyebrow">
              {isActive ? 'Ventana de carga en curso' : 'Próxima ventana de carga'}
            </p>
            <span className="live-dot" aria-hidden="true" />
          </div>

          <h2 id="charge-window-title" className="hero-window">
            {formatDayLabel(primaryWindow.start, now)}
            <span className="hero-window-separator"> · </span>
            {formatWindowRange(primaryWindow.start, primaryWindow.end, now)}
          </h2>

          <div className="hero-countdown-block">
            <p className="countdown-label">
              {isActive
                ? 'La luz termina en'
                : 'La próxima ventana comienza en'}
            </p>
            <p className="hero-countdown">{countdown}</p>
          </div>

          <div className="hero-meta">
            <span className="chip">
              <Icon name="clock" size={17} />
              {formatDuration(primaryWindow.durationMin)}
              {isActive ? ' en total' : ' de carga'}
            </span>
            {activeDevice && activeEstimate !== null && (
              <span className="chip chip-estimate">
                <Icon name="battery" size={17} />≈ {activeEstimate}% · {activeDevice.name}
              </span>
            )}
          </div>

          {activeDevice && activeEstimate !== null && (
            <p className="estimate-note">
              Estimación desde 0% con {activeDevice.name}
              {isActive ? ' en el tiempo restante' : ' durante esta ventana'}.
            </p>
          )}

          {!activeDevice && (
            <a className="inline-link" href="#/dispositivos">
              Añade un dispositivo para estimar la carga
              <Icon name="arrow-right" size={17} />
            </a>
          )}
        </section>
      ) : (
        <section className="empty-card" aria-label="Ventanas de carga">
          <span className="empty-icon">
            <Icon name={status === 'unknown' ? 'calendar' : 'plug'} size={30} />
          </span>
          <h2>
            {status === 'unknown'
              ? 'Horario no disponible'
              : 'Sin ventanas de carga'}
          </h2>
          <p>
            {status === 'unknown'
              ? 'Todavía no hay horas con luz registradas para este circuito. Añádelas para ver tu estado y las próximas ventanas de carga.'
              : 'No hay horas con luz registradas para los próximos 31 días. Revisa el horario de tu circuito.'}
          </p>
          <a className="btn btn-primary" href="#/circuito">
            Editar horario
          </a>
        </section>
      )}

      {chargePlan && chargePlan.steps.length > 1 && (
        <section className="section-block" aria-labelledby="charge-plan-title">
          <div className="section-heading">
            <h2 id="charge-plan-title">Plan de carga para esta ventana</h2>
          </div>
          <p className="report-copy">
            Orden recomendado para aprovechar la ventana: primero los equipos
            que se cargan antes. Los tiempos son una estimación.
          </p>
          <ol className="charge-plan">
            {chargePlan.steps.map((step, index) => (
              <li className="charge-plan-step" key={step.device.id}>
                <span className="charge-plan-index" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="charge-plan-copy">
                  <strong>{step.device.name}</strong>
                  <span>
                    {formatDuration(step.minutes)} ·{' '}
                    {step.fullyCharged
                      ? '100%'
                      : `≈ ${step.estimatedPercent}%`}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="section-block" aria-labelledby="upcoming-title">
        <div className="section-heading">
          <h2 id="upcoming-title">Siguientes ventanas</h2>
          <span className="section-count">{upcomingWindows.length}</span>
        </div>

        {upcomingWindows.length > 0 ? (
          <ul className="window-list">
            {upcomingWindows.map((window) => {
              const estimate = estimateForWindow(
                activeDevice,
                window.durationMin,
              );
              return (
                <li
                  className="window-item"
                  key={`${window.start.getTime()}-${window.end.getTime()}`}
                >
                  <span className="window-icon" aria-hidden="true">
                    <Icon name="bolt" size={21} />
                  </span>
                  <div className="window-info">
                    <p className="window-day">
                      {formatDayLabel(window.start, now)}
                    </p>
                    <p className="window-time">
                      {formatWindowRange(window.start, window.end, now)}
                    </p>
                    {activeDevice && estimate !== null && (
                      <p className="window-estimate">
                        ≈ {estimate}% con {activeDevice.name}
                      </p>
                    )}
                  </div>
                  <span className="window-duration">
                    {formatDuration(window.durationMin)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty-list-copy">
            No hay más ventanas registradas en los próximos 31 días.
          </p>
        )}
      </section>

      {notificationsSupported() && !settings.notificationsEnabled && (
        <a className="notice-card" href="#/ajustes">
          <span className="notice-icon">
            <Icon name="bell" size={22} />
          </span>
          <span className="notice-copy">
            <strong>Aviso antes del apagón</strong>
            <span>Programa un recordatorio local en tu teléfono.</span>
          </span>
          <Icon name="arrow-right" size={20} />
        </a>
      )}

      <footer className="last-update">
        <Icon name="clock" size={15} />
        <span>
          {`${
            schedulesAreDemo
              ? 'Horarios de ejemplo'
              : 'Última actualización de horarios'
          }: ${formatDateTime(lastScheduleUpdate)}`}
          {schedulesAreDemo ? ' · no son datos reales verificados' : ''}
        </span>
      </footer>
    </div>
  );
}
