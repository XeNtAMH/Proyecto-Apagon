import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import {
  findClosestCircuit,
  prefetchCircuitPoints,
} from '../lib/circuitLookup';
import {
  listMunicipalities,
  listProvinces,
  searchCircuits,
  type CircuitSearchMatch,
} from '../lib/circuitSearch';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAppStore } from '../store/useAppStore';

type Flow = 'elegir' | 'mapa' | 'buscar';
type Feedback = { type: 'success' | 'error'; message: string };
type MapPhase = 'loading' | 'ready' | 'error';
type LookupPhase = 'idle' | 'searching' | 'found' | 'error';
type SearchPhase = 'idle' | 'loading' | 'ready' | 'error';

interface Candidate {
  circuitId: string;
  name: string;
  municipality: string | null;
  province: string | null;
  distanceMeters: number | null;
}

const TOO_FAR_MESSAGE =
  'No pudimos encontrar un circuito cerca. Acerca el mapa y toca de nuevo en tu zona.';
const LOOKUP_ERROR_MESSAGE =
  'No pudimos cargar los circuitos cercanos. Revisa tu conexión e inténtalo de nuevo.';
const GEOLOCATION_ERROR_MESSAGE =
  'No pudimos obtener tu ubicación. Toca el mapa para elegir tu zona manualmente.';
const SEARCH_ERROR_MESSAGE =
  'No pudimos cargar la lista de circuitos. Revisa tu conexión e inténtalo de nuevo.';

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'No se pudieron cargar los datos de zonas.';
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 60_000,
    });
  });
}

export function MiCircuitoPage() {
  const selectLocatedCircuit = useAppStore(
    (state) => state.selectLocatedCircuit,
  );
  const online = useOnlineStatus();

  const [flow, setFlow] = useState<Flow>('elegir');
  const [candidate, setCandidate] = useState<Candidate | null>(null);

  const [mapPhase, setMapPhase] = useState<MapPhase>('loading');
  const [lookupPhase, setLookupPhase] = useState<LookupPhase>('idle');
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const [searchPhase, setSearchPhase] = useState<SearchPhase>('idle');
  const [query, setQuery] = useState('');
  const [province, setProvince] = useState('');
  const [provinces, setProvinces] = useState<string[]>([]);
  const [municipality, setMunicipality] = useState('');
  const [results, setResults] = useState<CircuitSearchMatch[]>([]);
  const [points, setPoints] = useState<Awaited<
    ReturnType<typeof prefetchCircuitPoints>
  > | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const gpsRef = useRef<(() => void) | null>(null);
  const lookupToken = useRef(0);
  const redirectTimer = useRef<number | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);

  useEffect(
    () => () => {
      if (redirectTimer.current !== null) {
        window.clearTimeout(redirectTimer.current);
      }
    },
    [],
  );

  const resetSelection = () => {
    setCandidate(null);
    setMapNotice(null);
    setSearchNotice(null);
    setFeedback(null);
    setLookupPhase('idle');
  };

  const chooseFlow = (nextFlow: Flow) => {
    setFlow(nextFlow);
    resetSelection();
  };

  const handleSave = async () => {
    if (!candidate || saving) return;

    setSaving(true);
    setFeedback(null);

    try {
      await selectLocatedCircuit({
        circuitId: candidate.circuitId,
        circuitName: candidate.name,
        municipality: candidate.municipality ?? '',
      });
      setSaving(false);
      setFeedback({ type: 'success', message: '¡Circuito guardado!' });
      redirectTimer.current = window.setTimeout(() => {
        window.location.hash = '#/';
      }, 900);
    } catch (error) {
      setSaving(false);
      setFeedback({ type: 'error', message: getErrorMessage(error) });
    }
  };

  // Carga perezosa de los puntos al abrir el buscador (no en el arranque).
  useEffect(() => {
    if (flow !== 'buscar') return;

    let cancelled = false;
    setSearchPhase('loading');
    setSearchNotice(null);

    void prefetchCircuitPoints()
      .then((loaded) => {
        if (cancelled) return;
        setPoints(loaded);
        setProvinces(listProvinces(loaded));
        setSearchPhase('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setSearchPhase('error');
        setSearchNotice(SEARCH_ERROR_MESSAGE);
      });

    return () => {
      cancelled = true;
    };
  }, [flow]);

  const municipalities = useMemo(
    () => (points ? listMunicipalities(points, province) : []),
    [points, province],
  );

  useEffect(() => {
    if (!points) return;
    setResults(
      searchCircuits(points, query, { province, municipality, limit: 40 }),
    );
  }, [points, query, province, municipality]);

  useEffect(() => {
    if (flow !== 'mapa') return;
    const container = mapContainerRef.current;
    if (!container) return;

    // Descarga perezosa: solo al entrar en el mapa, nunca en el arranque.
    void prefetchCircuitPoints().catch(() => {
      // El error se muestra cuando el usuario toca el mapa o pulsa GPS.
    });

    let cancelled = false;
    let map: LeafletMap | null = null;
    let marker: Marker | null = null;

    setMapPhase('loading');
    setMapNotice(null);
    setLookupPhase('idle');
    setCandidate(null);

    const lookup = async (lat: number, lng: number) => {
      const token = ++lookupToken.current;
      setLookupPhase('searching');
      setMapNotice(null);
      setCandidate(null);
      setFeedback(null);

      try {
        const result = await findClosestCircuit(lat, lng);
        if (cancelled || token !== lookupToken.current) return;

        if ('error' in result) {
          setLookupPhase('error');
          setMapNotice(TOO_FAR_MESSAGE);
          return;
        }

        setCandidate({
          circuitId: result.circuitId,
          name: result.circuitName,
          municipality: result.municipality || null,
          province: result.province || null,
          distanceMeters: result.distanceMeters,
        });
        setLookupPhase('found');
      } catch {
        if (cancelled || token !== lookupToken.current) return;
        setLookupPhase('error');
        setMapNotice(LOOKUP_ERROR_MESSAGE);
      }
    };

    void (async () => {
      try {
        const L = await import('leaflet');
        await import('leaflet/dist/leaflet.css');
        if (cancelled || !mapContainerRef.current) return;

        map = L.map(mapContainerRef.current, {
          center: [22.4, -79.5],
          zoom: 7,
          zoomControl: true,
        });

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        window.requestAnimationFrame(() => map?.invalidateSize());

        // Icono propio: evita depender de las imágenes del marcador por defecto
        // de Leaflet, que pueden perderse al empaquetar la app.
        const pinIcon = L.divIcon({
          className: 'mi-pin',
          html: '<span></span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const placeMarker = (lat: number, lng: number) => {
          if (!map) return;
          if (marker) {
            marker.setLatLng([lat, lng]);
            return;
          }
          marker = L.marker([lat, lng], {
            draggable: true,
            icon: pinIcon,
          }).addTo(map);
          marker.on('dragend', () => {
            const position = marker?.getLatLng();
            if (!position) return;
            void lookup(position.lat, position.lng);
          });
        };

        map.on('click', (event) => {
          const { lat, lng } = event.latlng;
          placeMarker(lat, lng);
          void lookup(lat, lng);
        });

        gpsRef.current = () => {
          if (!map) return;
          if (!navigator.geolocation) {
            setMapNotice(GEOLOCATION_ERROR_MESSAGE);
            return;
          }

          setLocating(true);
          setMapNotice(null);

          getCurrentPosition()
            .then((position) => {
              if (cancelled || !map) return;
              const { latitude, longitude } = position.coords;
              map.setView([latitude, longitude], 15);
              placeMarker(latitude, longitude);
              void lookup(latitude, longitude);
            })
            .catch(() => {
              if (!cancelled) setMapNotice(GEOLOCATION_ERROR_MESSAGE);
            })
            .finally(() => {
              if (!cancelled) setLocating(false);
            });
        };

        setMapPhase('ready');
        window.requestAnimationFrame(() => map?.invalidateSize());
      } catch {
        if (!cancelled) setMapPhase('error');
      }
    })();

    return () => {
      cancelled = true;
      lookupToken.current += 1;
      gpsRef.current = null;
      setLocating(false);
      if (map) {
        map.remove();
        map = null;
      }
    };
  }, [flow]);

  const saveDisabled = saving || feedback?.type === 'success';

  // Al aparecer el resultado, lo acercamos a la vista: en móvil el mapa ocupa
  // 400 px y la tarjeta quedaría por debajo del pliegue.
  useEffect(() => {
    if (!candidate) return;
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [candidate]);

  const resultSummary = useMemo(() => {
    if (!candidate) return '';
    const place = [candidate.province, candidate.municipality]
      .filter(Boolean)
      .join(' · ');
    if (place && candidate.distanceMeters !== null) {
      return `${place} · a ${formatDistance(
        candidate.distanceMeters,
      )} de tu ubicación`;
    }
    if (place) return place;
    if (candidate.distanceMeters !== null) {
      return `A ${formatDistance(candidate.distanceMeters)} de tu ubicación`;
    }
    return 'Circuito seleccionado';
  }, [candidate]);

  const chooseCandidate = (match: CircuitSearchMatch) => {
    setCandidate({
      circuitId: match.circuitId,
      name: match.circuitName,
      municipality: match.municipality || null,
      province: match.province || null,
      distanceMeters: null,
    });
    setFeedback(null);
    setSearchNotice(null);
  };

  return (
    <div className="page mi-circuito-page">
      <header className="mi-header">
        <h1>Mi circuito</h1>
        <p>¿Dónde vives?</p>
      </header>

      {flow === 'elegir' ? (
        <div className="mi-choice">
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => chooseFlow('buscar')}
          >
            Buscar por nombre o municipio
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => chooseFlow('mapa')}
          >
            Buscar en el mapa
          </button>

          {!online && (
            <p className="inline-message warning" role="status">
              Sin conexión: el mapa puede no verse. Usa el buscador por nombre
              o municipio, que funciona con los datos guardados.
            </p>
          )}

          <aside className="mi-help" aria-labelledby="mi-help-title">
            <h2 id="mi-help-title">¿Qué puedes hacer aquí?</h2>
            <ol className="mi-help-steps">
              <li>
                Busca tu circuito por nombre o municipio, o localízalo tocando el
                mapa o con tu ubicación actual.
              </li>
              <li>
                La app te mostrará el nombre del circuito y, si usas el mapa, la
                distancia.
              </li>
              <li>
                Guárdalo para consultar sus horarios de apagón y planificar tus
                ventanas con luz.
              </li>
            </ol>
          </aside>
        </div>
      ) : (
        <button
          className="mi-back"
          type="button"
          onClick={() => chooseFlow('elegir')}
        >
          ← Volver
        </button>
      )}

      {flow === 'buscar' && (
        <section
          className="mi-flow mi-search"
          aria-labelledby="mi-search-title"
        >
          <h2 id="mi-search-title" className="mi-search-title">
            Buscar circuito
          </h2>

          <div className="mi-search-fields">
            <label className="field">
              <span>Nombre o municipio</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ej.: PD 1081, Centro Habana…"
                autoComplete="off"
              />
            </label>

            <label className="field">
              <span>Provincia</span>
              <select
                value={province}
                onChange={(event) => {
                  setProvince(event.target.value);
                  setMunicipality('');
                }}
                disabled={searchPhase !== 'ready'}
              >
                <option value="">Todas las provincias</option>
                {provinces.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Municipio</span>
              <select
                value={municipality}
                onChange={(event) => setMunicipality(event.target.value)}
                disabled={searchPhase !== 'ready'}
              >
                <option value="">Todos los municipios</option>
                {municipalities.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {searchPhase === 'loading' && (
            <p className="mi-status" role="status">
              Cargando la lista de circuitos…
            </p>
          )}

          {searchNotice && (
            <p className="mi-banner" role="alert">
              {searchNotice}
            </p>
          )}

          {searchPhase === 'ready' && (
            <p className="mi-status" role="status">
              {results.length === 0
                ? 'No hay circuitos que coincidan. Prueba con otra palabra.'
                : `${results.length} circuito${
                    results.length === 1 ? '' : 's'
                  } encontrado${results.length === 1 ? '' : 's'}.`}
            </p>
          )}

          {searchPhase === 'ready' && results.length > 0 && (
            <ul className="mi-search-results" aria-label="Circuitos">
              {results.map((match) => (
                <li key={match.circuitId}>
                  <button
                    type="button"
                    className={`mi-search-result${
                      candidate?.circuitId === match.circuitId
                        ? ' is-selected'
                        : ''
                    }`}
                    onClick={() => chooseCandidate(match)}
                    aria-pressed={candidate?.circuitId === match.circuitId}
                  >
                    <strong>{match.circuitName}</strong>
                    <span>
                      {[match.province, match.municipality]
                        .filter(Boolean)
                        .join(' · ') || 'Ubicación sin datos'}{' '}
                      · ID {match.circuitId}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {flow === 'mapa' && (
        <section className="mi-flow" aria-label="Elegir el circuito en el mapa">
          {!online && (
            <p className="mi-banner" role="status">
              Sin conexión: el mapa puede aparecer en blanco, pero la búsqueda
              del circuito se hace en tu dispositivo. También puedes volver y
              usar el buscador por nombre o municipio.
            </p>
          )}

          <div className="mi-map-wrap">
            <div
              ref={mapContainerRef}
              className="mi-map"
              role="application"
              aria-label="Mapa: toca el punto donde vives"
            />
            <button
              className="mi-gps"
              type="button"
              onClick={() => gpsRef.current?.()}
              disabled={locating || mapPhase !== 'ready'}
            >
              {locating ? 'Buscando tu ubicación…' : 'Usar mi ubicación actual'}
            </button>
          </div>

          {mapPhase === 'loading' && (
            <p className="mi-status" role="status">
              Cargando el mapa…
            </p>
          )}

          {mapPhase === 'error' && (
            <p className="mi-banner" role="alert">
              El mapa no se pudo cargar. Revisa tu conexión e inténtalo de
              nuevo o usa el buscador por nombre.
            </p>
          )}

          {lookupPhase === 'searching' && (
            <p className="mi-status" role="status">
              Buscando tu circuito…
            </p>
          )}

          {mapNotice && (
            <p className="mi-banner" role="alert">
              {mapNotice}
            </p>
          )}
        </section>
      )}

      {flow !== 'elegir' && candidate && (
        <section className="mi-result" aria-live="polite" ref={resultRef}>
          <p className="eyebrow">Resultado de la búsqueda</p>
          <h2 className="mi-result-title">{candidate.name}</h2>
          <p className="mi-result-meta">{resultSummary}</p>

          {feedback && (
            <p
              className={`inline-message ${feedback.type}`}
              role={feedback.type === 'error' ? 'alert' : 'status'}
            >
              {feedback.message}
            </p>
          )}

          <button
            className="btn btn-accent mi-save"
            type="button"
            onClick={() => void handleSave()}
            disabled={saveDisabled}
          >
            {saving ? 'Guardando…' : 'Guardar circuito'}
          </button>
        </section>
      )}

      {flow !== 'elegir' && !candidate && feedback && (
        <p
          className={`inline-message ${feedback.type}`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </p>
      )}

      <footer className="mi-data-note">
        <p>
          Circuitos y municipios:{' '}
          <a
            href="https://circuitos.masvoces.net"
            target="_blank"
            rel="noreferrer"
          >
            circuitos.masvoces.net
          </a>
          . Mapa:{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap
          </a>
          . La ubicación no se envía a nuestros servidores; las teselas del mapa
          sí se descargan de OpenStreetMap. Las zonas que ya has visto se guardan
          para consultarlas sin conexión.
        </p>
      </footer>
    </div>
  );
}
