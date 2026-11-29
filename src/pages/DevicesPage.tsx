import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import {
  CATEGORY_META_BY_ID,
  DEVICE_CATEGORY_META,
  UNKNOWN_DEVICE_SUFFIX,
  createUnknownDevice,
  getCategoryMeta,
  isUnknownDeviceId,
} from '../lib/deviceCategories';
import type {
  CatalogDevice,
  DeviceCategory,
  LoadedDeviceCatalog,
} from '../lib/deviceCatalog';
import {
  brandCounts,
  deviceDisplayName,
  groupByCategory,
  searchDevices,
} from '../lib/deviceSearch';
import { createId } from '../lib/id';
import { getCapacityWh } from '../lib/schedule';
import { useAppStore } from '../store/useAppStore';
import type { Device } from '../types';

type CapacityUnit = 'mah' | 'wh';
type FeedbackType = 'error' | 'success' | 'warning';
type Feedback = { type: FeedbackType; message: string };

interface DeviceFormState {
  name: string;
  capacity: string;
  unit: CapacityUnit;
  chargerWatts: string;
  efficiency: string;
}

const EMPTY_FORM: DeviceFormState = {
  name: '',
  capacity: '10000',
  unit: 'mah',
  chargerWatts: '20',
  efficiency: '85',
};

/** Resultados que se pintan de una vez; «Ver más» añade otro bloque. */
const RESULTS_STEP = 30;
/** Marcas que se ofrecen como filtro rápido dentro de una categoría. */
const BRAND_CHIPS = 8;

const NUMBER_FORMAT = new Intl.NumberFormat('es', {
  maximumFractionDigits: 1,
});

function toNumber(value: string): number {
  return Number(value.replace(',', '.'));
}

function formatCapacity(device: Device): string {
  if (device.capacityWh) {
    return `${NUMBER_FORMAT.format(device.capacityWh)} Wh`;
  }
  if (device.capacityMah) {
    return `${NUMBER_FORMAT.format(device.capacityMah)} mAh · ≈${NUMBER_FORMAT.format(
      getCapacityWh(device),
    )} Wh`;
  }
  return 'Capacidad sin definir';
}

function formFromDevice(device: Device): DeviceFormState {
  return {
    name: device.name,
    capacity: String(device.capacityWh ?? device.capacityMah ?? ''),
    unit: device.capacityWh ? 'wh' : 'mah',
    chargerWatts: String(device.chargerWatts),
    efficiency: String(Math.round((device.efficiency ?? 0.85) * 100)),
  };
}

/** ¿Sigue siendo el equipo «No sé» con los valores conservadores sin tocar? */
function isConservativeDevice(device: Device): boolean {
  const presetId = device.presetId;
  if (!isUnknownDeviceId(presetId)) return false;

  const category = presetId!.slice(
    0,
    presetId!.length - UNKNOWN_DEVICE_SUFFIX.length,
  ) as DeviceCategory;
  const meta = CATEGORY_META_BY_ID[category];
  if (!meta) return true;

  return (
    Math.abs(getCapacityWh(device) - meta.fallback.batteryWh) < 0.15 &&
    Math.abs(device.chargerWatts - meta.fallback.chargeWatts) < 0.01
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'No se pudo guardar el dispositivo.';
}

interface DeviceRowProps {
  device: CatalogDevice;
  showCategory?: boolean;
  disabled?: boolean;
  onSelect: (device: CatalogDevice) => void;
}

/** Fila de resultado: icono del tipo, nombre y datos técnicos resumidos. */
function DeviceRow({
  device,
  showCategory = false,
  disabled = false,
  onSelect,
}: DeviceRowProps) {
  const meta = getCategoryMeta(device.category);
  return (
    <button
      className="preset-option"
      type="button"
      onClick={() => onSelect(device)}
      disabled={disabled}
    >
      <span className="category-icon category-icon-small" aria-hidden="true">
        <Icon name={meta.icon} size={20} />
      </span>
      <span className="preset-copy">
        <span className="preset-name">{deviceDisplayName(device)}</span>
        <span className="preset-specs">
          {showCategory ? `${meta.label} · ` : ''}
          {NUMBER_FORMAT.format(device.batteryWh)} Wh ·{' '}
          {NUMBER_FORMAT.format(device.chargeWatts)} W
        </span>
      </span>
      <Icon name="arrow-right" size={19} />
    </button>
  );
}

export function DevicesPage() {
  const devices = useAppStore((state) => state.devices);
  const settings = useAppStore((state) => state.settings);
  const saveDevice = useAppStore((state) => state.saveDevice);
  const deleteDevice = useAppStore((state) => state.deleteDevice);
  const updateSettings = useAppStore((state) => state.updateSettings);

  const [catalog, setCatalog] = useState<LoadedDeviceCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState<DeviceCategory | null>(null);
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState<string | null>(null);
  const [limit, setLimit] = useState(RESULTS_STEP);

  const [editorId, setEditorId] = useState<string | null>(null);
  const [editorJustSaved, setEditorJustSaved] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [form, setForm] = useState<DeviceFormState>(EMPTY_FORM);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // El catálogo vive en un chunk aparte: nunca entra en el JS inicial.
  // `loadDeviceCatalog` intenta `data/devices.json` y cae al respaldo del
  // bundle si no hay red, así que la pantalla siempre tiene equipos.
  useEffect(() => {
    if (catalog) return;
    let cancelled = false;
    setCatalogError(null);

    import('../lib/deviceCatalog')
      .then((module) => module.loadDeviceCatalog())
      .then((loaded) => {
        if (!cancelled) setCatalog(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogError(
            'No se pudo cargar el catálogo de dispositivos. Revisa la conexión e inténtalo de nuevo.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [catalog, catalogAttempt]);

  const editorDevice = devices.find((device) => device.id === editorId);

  const openPicker = () => {
    setPickerOpen(true);
    setCategory(null);
    setQuery('');
    setBrand(null);
    setLimit(RESULTS_STEP);
    setEditorId(null);
    setEditorJustSaved(false);
    setAdvancedOpen(false);
    setForm(EMPTY_FORM);
    setFeedback(null);
  };

  const closePicker = () => {
    setPickerOpen(false);
    setCategory(null);
    setQuery('');
    setBrand(null);
    setLimit(RESULTS_STEP);
  };

  const closeEditor = () => {
    setEditorId(null);
    setEditorJustSaved(false);
    setAdvancedOpen(false);
    setForm(EMPTY_FORM);
  };

  const openEdit = (device: Device) => {
    setPickerOpen(false);
    setCategory(null);
    setQuery('');
    setBrand(null);
    setEditorId(device.id);
    setEditorJustSaved(false);
    setAdvancedOpen(true);
    setForm(formFromDevice(device));
    setFeedback(null);
  };

  const updateForm = (patch: Partial<DeviceFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
  };

  const handleDeviceSelect = async (selected: CatalogDevice) => {
    if (saving) return;

    const device: Device = {
      id: createId('device'),
      name: deviceDisplayName(selected),
      capacityWh: selected.batteryWh,
      chargerWatts: selected.chargeWatts,
      efficiency: selected.efficiency,
      presetId: selected.id,
    };

    setSaving(true);
    setFeedback(null);
    try {
      await saveDevice(device);
      closePicker();
      setEditorId(device.id);
      setEditorJustSaved(true);
      setAdvancedOpen(false);
      setForm(formFromDevice(device));

      const isFallback = isUnknownDeviceId(selected.id);
      setFeedback({
        type: isFallback ? 'warning' : 'success',
        message: isFallback
          ? `${device.name} añadido con valores conservadores (${NUMBER_FORMAT.format(
              selected.batteryWh,
            )} Wh · ${NUMBER_FORMAT.format(
              selected.chargeWatts,
            )} W). Si conoces los datos de la etiqueta, ajústalos en «Ajustes avanzados».`
          : `${device.name} añadido. Ya puedes usarlo para estimar la carga.`,
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = form.name.trim();
    const capacity = toNumber(form.capacity);
    const chargerWatts = toNumber(form.chargerWatts);
    const efficiencyPercent = toNumber(form.efficiency);

    if (!name) {
      setFeedback({ type: 'error', message: 'Escribe un nombre para el equipo.' });
      return;
    }
    if (!Number.isFinite(capacity) || capacity <= 0) {
      setFeedback({
        type: 'error',
        message: 'La capacidad debe ser un número mayor que cero.',
      });
      return;
    }
    if (!Number.isFinite(chargerWatts) || chargerWatts <= 0) {
      setFeedback({
        type: 'error',
        message: 'La potencia del cargador debe ser mayor que cero.',
      });
      return;
    }
    if (
      !Number.isFinite(efficiencyPercent) ||
      efficiencyPercent < 1 ||
      efficiencyPercent > 100
    ) {
      setFeedback({
        type: 'error',
        message: 'La eficiencia debe estar entre 1% y 100%.',
      });
      return;
    }

    const existing = editorId
      ? devices.find((device) => device.id === editorId)
      : undefined;

    const device: Device = {
      id: editorId ?? createId('device'),
      name,
      chargerWatts,
      efficiency: efficiencyPercent / 100,
    };
    if (existing?.presetId) {
      device.presetId = existing.presetId;
    }

    if (form.unit === 'mah') {
      device.capacityMah = capacity;
    } else {
      device.capacityWh = capacity;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await saveDevice(device);
      setFeedback({
        type: 'success',
        message: editorJustSaved
          ? 'Ajustes guardados.'
          : 'Dispositivo actualizado.',
      });
      closeEditor();
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (device: Device) => {
    if (
      !window.confirm(
        `¿Eliminar "${device.name}"? La estimación de carga dejará de usar sus datos.`,
      )
    ) {
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await deleteDevice(device.id);
      if (editorId === device.id) closeEditor();
      setFeedback({ type: 'success', message: 'Dispositivo eliminado.' });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleSetActive = async (device: Device) => {
    setFeedback(null);
    try {
      await updateSettings({ activeDeviceId: device.id });
      setFeedback({
        type: 'success',
        message: `${device.name} se usará para estimar carga en Inicio.`,
      });
    } catch (error) {
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    }
  };

  const capacityPreview = (() => {
    const rawCapacity = toNumber(form.capacity);
    if (!Number.isFinite(rawCapacity) || rawCapacity <= 0) return null;
    const capacityWh =
      form.unit === 'mah' ? (rawCapacity * 3.7) / 1000 : rawCapacity;
    return Math.round(capacityWh * 10) / 10;
  })();

  const categoryMeta = category ? getCategoryMeta(category) : null;

  /** Coincidencias en toda la lista o dentro de la categoría elegida. */
  const matches = useMemo(() => {
    if (!catalog) return [];
    return searchDevices(catalog.devices, query, { category });
  }, [catalog, query, category]);

  const brands = useMemo(() => {
    if (!catalog || !category) return [];
    return brandCounts(
      catalog.devices.filter((device) => device.category === category),
    ).slice(0, BRAND_CHIPS);
  }, [catalog, category]);

  const filtered = useMemo(
    () => (brand ? matches.filter((device) => device.brand === brand) : matches),
    [matches, brand],
  );

  const visible = useMemo(
    () => filtered.slice(0, limit),
    [filtered, limit],
  );

  const groups = useMemo(
    () => (category ? [] : groupByCategory(visible)),
    [category, visible],
  );

  const unknownDevice = category ? createUnknownDevice(category) : null;
  const searching = query.trim().length > 0;

  const updateQuery = (value: string) => {
    setQuery(value);
    setBrand(null);
    setLimit(RESULTS_STEP);
  };

  const pickCategory = (id: DeviceCategory) => {
    setCategory(id);
    setBrand(null);
    setLimit(RESULTS_STEP);
  };

  const clearCategory = () => {
    setCategory(null);
    setQuery('');
    setBrand(null);
    setLimit(RESULTS_STEP);
  };

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Planificación</p>
        <h1>Dispositivos</h1>
        <p>
          Elige qué quieres cargar y el modelo. Con eso calculamos cuánta batería
          recupera durante cada ventana con luz.
        </p>
      </header>

      <div className="toolbar">
        <button
          className="btn btn-primary"
          type="button"
          onClick={openPicker}
          disabled={saving || pickerOpen}
        >
          <Icon name="plus" size={20} />
          Añadir dispositivo
        </button>
      </div>

      {feedback && (
        <p
          className={`inline-message ${feedback.type}`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </p>
      )}

      {pickerOpen && (
        <section
          className="card device-picker-card"
          aria-labelledby="device-picker-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">Paso {category ? 2 : 1} de 2</p>
              <h2 id="device-picker-title">
                {categoryMeta
                  ? `¿Cuál es tu ${categoryMeta.label.toLowerCase()}?`
                  : '¿Qué equipo quieres cargar?'}
              </h2>
            </div>
            <button
              className="icon-button"
              type="button"
              onClick={closePicker}
              aria-label="Cerrar selección de dispositivo"
            >
              ✕
            </button>
          </div>

          {catalogError && (
            <div className="inline-message error">
              <p>{catalogError}</p>
              <button
                className="btn btn-quiet btn-small"
                type="button"
                onClick={() => setCatalogAttempt((attempt) => attempt + 1)}
              >
                Reintentar
              </button>
            </div>
          )}

          {!catalog && !catalogError && (
            <p className="hint" role="status">
              Cargando catálogo de dispositivos…
            </p>
          )}

          {catalog && !category && (
            <div className="device-picker-step">
              <div className="device-search">
                <label className="field">
                  <span>Busca tu equipo</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => updateQuery(event.target.value)}
                    placeholder="Marca, modelo o como lo llamas…"
                    autoComplete="off"
                  />
                </label>
                <p className="hint">
                  Sirve el nombre del equipo o lo que es: «Samsung A03»,
                  «batería», «abanico», «bombillo», «no break». Hay{' '}
                  {NUMBER_FORMAT.format(catalog.devices.length)} equipos en la
                  lista.
                </p>
              </div>

              {searching && (
                <>
                  <p className="hint" role="status">
                    {filtered.length}{' '}
                    {filtered.length === 1
                      ? 'equipo encontrado'
                      : 'equipos encontrados'}
                    .
                  </p>

                  {filtered.length > 0 ? (
                    <div className="result-groups">
                      {groups.map((group) => (
                        <div className="result-group" key={group.category}>
                          <p className="result-group-head">{group.label}</p>
                          <ul className="preset-list">
                            {group.devices.map((item) => (
                              <li key={item.id}>
                                <DeviceRow
                                  device={item}
                                  showCategory
                                  disabled={saving}
                                  onSelect={handleDeviceSelect}
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="empty-list-copy">
                      No encontramos «{query.trim()}». Prueba con la marca o
                      elige el tipo de equipo abajo: dentro de cada tipo puedes
                      usar «No sé cuál es».
                    </p>
                  )}

                  {filtered.length > visible.length && (
                    <button
                      className="btn btn-quiet btn-small result-more"
                      type="button"
                      onClick={() => setLimit((current) => current + RESULTS_STEP)}
                    >
                      Ver más resultados ({filtered.length - visible.length})
                    </button>
                  )}
                </>
              )}

              <p className="picker-divider">
                <span>
                  {searching
                    ? 'O elige el tipo de equipo'
                    : 'Elige el tipo de equipo'}
                </span>
              </p>

              <div className="category-grid">
                {DEVICE_CATEGORY_META.map((item) => (
                  <button
                    className="category-option"
                    key={item.id}
                    type="button"
                    onClick={() => pickCategory(item.id)}
                    disabled={saving}
                  >
                    <span className="category-icon" aria-hidden="true">
                      <Icon name={item.icon} size={25} />
                    </span>
                    <span className="category-copy">
                      <span className="category-label">{item.label}</span>
                      <span className="category-hint">{item.hint}</span>
                    </span>
                  </button>
                ))}
              </div>

              {catalog.source === 'local' && (
                <p className="hint">
                  Catálogo guardado en el dispositivo (sin conexión). Se
                  actualizará la próxima vez que abras la app con internet.
                </p>
              )}
            </div>
          )}

          {catalog && category && categoryMeta && (
            <div className="device-picker-step">
              <button
                className="inline-link back-link"
                type="button"
                onClick={clearCategory}
              >
                ← Cambiar tipo de equipo
              </button>

              <p className="category-context">
                <Icon name={categoryMeta.icon} size={18} />
                <span>
                  {categoryMeta.hint}. Por ejemplo:{' '}
                  {categoryMeta.examples.join(', ')}.
                </span>
              </p>

              <label className="field">
                <span>Buscar {categoryMeta.label.toLowerCase()}</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => updateQuery(event.target.value)}
                  placeholder={`Ej. ${categoryMeta.examples[0]}`}
                  autoComplete="off"
                />
              </label>

              {brands.length > 1 && (
                <div
                  className="brand-chips"
                  role="group"
                  aria-label="Filtrar por marca"
                >
                  <button
                    className={`brand-chip${brand === null ? ' is-active' : ''}`}
                    type="button"
                    onClick={() => setBrand(null)}
                  >
                    Todas
                  </button>
                  {brands.map((item) => (
                    <button
                      className={`brand-chip${brand === item.brand ? ' is-active' : ''}`}
                      key={item.brand}
                      type="button"
                      onClick={() =>
                        setBrand(brand === item.brand ? null : item.brand)
                      }
                    >
                      {item.brand}
                      <span className="brand-count">{item.count}</span>
                    </button>
                  ))}
                </div>
              )}

              <p className="hint" role="status">
                {filtered.length}{' '}
                {filtered.length === 1 ? 'modelo' : 'modelos'}
                {brand ? ` de ${brand}` : ''} en{' '}
                {categoryMeta.label.toLowerCase()}.
              </p>

              {visible.length > 0 ? (
                <ul className="preset-list">
                  {visible.map((item) => (
                    <li key={item.id}>
                      <DeviceRow
                        device={item}
                        disabled={saving}
                        onSelect={handleDeviceSelect}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty-list-copy">
                  No hay coincidencias{brand ? ` de ${brand}` : ''} en{' '}
                  {categoryMeta.label.toLowerCase()}.{' '}
                  {brand && (
                    <button
                      className="inline-link"
                      type="button"
                      onClick={() => setBrand(null)}
                    >
                      Quitar filtro de marca
                    </button>
                  )}
                </p>
              )}

              {visible.length < filtered.length && (
                <button
                  className="btn btn-quiet btn-small result-more"
                  type="button"
                  onClick={() => setLimit((current) => current + RESULTS_STEP)}
                >
                  Ver más modelos ({filtered.length - visible.length})
                </button>
              )}

              {unknownDevice && (
                <button
                  className="preset-option preset-unknown"
                  type="button"
                  onClick={() => void handleDeviceSelect(unknownDevice)}
                  disabled={saving}
                >
                  <span className="category-icon category-icon-small" aria-hidden="true">
                    <Icon name="check" size={18} />
                  </span>
                  <span className="preset-copy">
                    <span className="preset-name">No sé cuál es</span>
                    <span className="preset-specs">
                      Valores conservadores ·{' '}
                      {NUMBER_FORMAT.format(unknownDevice.batteryWh)} Wh ·{' '}
                      {NUMBER_FORMAT.format(unknownDevice.chargeWatts)} W
                    </span>
                  </span>
                  <Icon name="arrow-right" size={19} />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {editorDevice && (
        <section
          className="card device-form-card"
          aria-labelledby="device-editor-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                {editorJustSaved ? 'Guardado' : 'Editar'}
              </p>
              <h2 id="device-editor-title">{editorDevice.name}</h2>
            </div>
            <button
              className="icon-button"
              type="button"
              onClick={closeEditor}
              aria-label="Cerrar ajustes del dispositivo"
            >
              ✕
            </button>
          </div>

          <div className="device-specs">
            <span className="chip">{formatCapacity(editorDevice)}</span>
            <span className="chip">
              <Icon name="plug" size={16} />
              {NUMBER_FORMAT.format(editorDevice.chargerWatts)} W
            </span>
            <span className="chip">
              Eficiencia{' '}
              {Math.round((editorDevice.efficiency ?? 0.85) * 100)}%
            </span>
          </div>

          {editorJustSaved && (
            <p className="hint">
              Los valores se han copiado del catálogo. Puedes corregirlos si la
              etiqueta de tu equipo indica otra cosa.
            </p>
          )}

          <details
            className="advanced-settings"
            open={advancedOpen}
            onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
          >
            <summary>Ajustes avanzados</summary>

            <form className="device-form" onSubmit={handleSubmit}>
              <label className="field">
                <span>Nombre</span>
                <input
                  type="text"
                  value={form.name}
                  maxLength={120}
                  onChange={(event) => updateForm({ name: event.target.value })}
                  placeholder="Ej. Power bank 10.000 mAh"
                  required
                />
              </label>

              <div className="device-form-grid">
                <div className="field">
                  <span>Capacidad</span>
                  <div className="input-combo">
                    <input
                      type="number"
                      min="0.1"
                      step="any"
                      inputMode="decimal"
                      value={form.capacity}
                      onChange={(event) =>
                        updateForm({ capacity: event.target.value })
                      }
                      aria-label="Capacidad del dispositivo"
                      required
                    />
                    <select
                      value={form.unit}
                      onChange={(event) =>
                        updateForm({ unit: event.target.value as CapacityUnit })
                      }
                      aria-label="Unidad de capacidad"
                    >
                      <option value="mah">mAh</option>
                      <option value="wh">Wh</option>
                    </select>
                  </div>
                </div>

                <label className="field">
                  <span>Cargador (W)</span>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    inputMode="decimal"
                    value={form.chargerWatts}
                    onChange={(event) =>
                      updateForm({ chargerWatts: event.target.value })
                    }
                    required
                  />
                </label>
              </div>

              <label className="field">
                <span>Eficiencia de carga (%)</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  inputMode="numeric"
                  value={form.efficiency}
                  onChange={(event) =>
                    updateForm({ efficiency: event.target.value })
                  }
                  required
                />
              </label>

              <p className="hint">
                Si no conoces la eficiencia, deja 85%. Las capacidades en mAh se
                convierten a Wh asumiendo una batería de 3.7 V.
              </p>

              {capacityPreview !== null && (
                <p className="form-preview">
                  Capacidad útil aproximada:{' '}
                  <strong>{NUMBER_FORMAT.format(capacityPreview)} Wh</strong>
                </p>
              )}

              <div className="editor-actions">
                <button
                  className="btn btn-quiet"
                  type="button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving}
                >
                  <Icon name="check" size={20} />
                  {saving ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </details>
        </section>
      )}

      <section className="section-block" aria-labelledby="device-list-title">
        <div className="section-heading">
          <h2 id="device-list-title">Mis dispositivos</h2>
          <span className="section-count">{devices.length}</span>
        </div>

        {devices.length === 0 ? (
          <div className="empty-state compact">
            <span className="empty-icon">
              <Icon name="battery" size={28} />
            </span>
            <h3>Aún no hay dispositivos</h3>
            <p>
              Elige un modelo del catálogo para ver el porcentaje aproximado que
              recuperará durante cada ventana de luz.
            </p>
          </div>
        ) : (
          <ul className="device-list">
            {devices.map((device) => {
              const active = settings.activeDeviceId === device.id;
              const conservative = isConservativeDevice(device);

              return (
                <li className="device-card" key={device.id}>
                  <div className="device-card-head">
                    <span className={`device-icon${active ? ' is-active' : ''}`}>
                      <Icon name="battery" size={23} />
                    </span>
                    <div className="device-title-wrap">
                      <h3>{device.name}</h3>
                      {active && <span className="active-pill">En uso en Inicio</span>}
                    </div>
                  </div>

                  <div className="device-specs">
                    <span className="chip">{formatCapacity(device)}</span>
                    <span className="chip">
                      <Icon name="plug" size={16} />
                      {NUMBER_FORMAT.format(device.chargerWatts)} W
                    </span>
                    <span className="chip">
                      Eficiencia {Math.round((device.efficiency ?? 0.85) * 100)}%
                    </span>
                    {conservative && (
                      <span className="chip chip-warning">Valores estimados</span>
                    )}
                  </div>

                  <div className="device-actions">
                    <button
                      className="btn btn-quiet btn-small"
                      type="button"
                      onClick={() => openEdit(device)}
                      disabled={saving}
                    >
                      <Icon name="edit" size={17} />
                      Editar
                    </button>
                    {!active && (
                      <button
                        className="btn btn-quiet btn-small"
                        type="button"
                        onClick={() => handleSetActive(device)}
                        disabled={saving}
                      >
                        Usar en Inicio
                      </button>
                    )}
                    <button
                      className="btn btn-danger-ghost btn-small"
                      type="button"
                      onClick={() => handleDelete(device)}
                      disabled={saving}
                    >
                      <Icon name="trash" size={17} />
                      Eliminar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="data-note">
        La estimación es orientativa y parte de una batería vacía. La carga real
        varía según el cable, la temperatura y el dispositivo.
      </p>
    </div>
  );
}
