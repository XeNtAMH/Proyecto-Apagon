# Decisiones de diseño y producto

Este documento explica por qué la aplicación funciona como funciona. Sirve para
poder cambiar el código sin romper supuestos importantes.

## 1. Los horarios representan ventanas CON LUZ

**Decisión:** cada intervalo del JSON indica cuándo hay energía. El apagón es el
tiempo entre dos ventanas de luz.

**Motivo:** la app necesita calcular tanto el estado actual como el próximo
apagón y las ventanas de carga. Modelar la luz evita duplicar datos y permite
calcular correctamente una ventana nocturna.

**Consecuencia:** una lista vacía no significa “sin información” ni “sin
apagones”: significa que no hay ninguna ventana con luz definida para ese día.

## 2. Inicio igual a fin significa 24 horas

**Decisión:** `00:00–00:00` representa un día completo con luz, no una ventana
vacía.

**Consecuencia:** para no definir luz ese día se debe usar una lista vacía o
simplemente omitir la clave del día.

## 3. Una ventana nocturna pertenece al día declarado

**Decisión:** `22:00–02:00` empieza el día indicado y termina en la madrugada
del día siguiente.

**Motivo:** es la interpretación más natural para un horario semanal y evita
tener que repetir la misma información en dos días.

**Consecuencia:** la colección de ventanas empieza a calcular desde un día antes
del rango solicitado para incluir ventanas nocturnas que siguen vigentes.

## 4. Las ventanas solapadas o consecutivas se fusionan

**Decisión:** dos ventanas se consideran continuas cuando la segunda empieza en
el mismo instante en que termina la primera. En ese caso se convierten en una
sola ventana.

**Motivo:** evita mostrar dos ventanas de carga separadas cuando en la realidad
la luz nunca se cortó. La fusión se aplica también entre días.

**Consecuencia:** la duración que se muestra es la de la ventana fusionada.

## 5. El estado y el próximo apagón usan una búsqueda acotada

**Decisión:** las ventanas de carga se buscan hasta 31 días hacia adelante. Los
apagones se buscan desde 32 días atrás.

**Motivo:** un calendario semanal es teóricamente infinito. La app es una PWA
ligera y no debe recorrer fechas sin límite.

**Consecuencia:** si no hay ninguna ventana dentro del horizonte, la app no
inventa un apagón; devuelve que no hay próximo apagón conocido.

## 6. `getNextOutage` incluye el apagón en curso

**Decisión:** si ya se está dentro de un apagón, se devuelve ese apagón con su
inicio real y el comienzo de la siguiente ventana de luz como fin. Si hay luz,
se devuelve el próximo apagón completo.

**Motivo:** el usuario necesita saber en todo momento cuánto falta para que
vuelva la luz, no solo el siguiente corte futuro.

**Consecuencia:** la estimación de carga de una ventana activa usa solo el
tiempo restante, aunque la ventana completa sea más larga.

## 7. `getNextChargeWindows` conserva el inicio original

**Decisión:** la primera ventana devuelta puede ser la ventana activa. Se
incluye con su hora de inicio real, no con la hora actual.

**Motivo:** la UI debe poder explicar que la ventana ya había empezado, por
ejemplo “Hoy · 10:30 — 14:00”.

**Consecuencia:** para estimar la carga de esa ventana se usa el tiempo
restante, no `durationMin` completo.

## 8. Tiempo local con `Date` nativo

**Decisión:** no se instala `date-fns` ni otra librería de fechas. Se usa
`Date` y utilidades propias con fecha/hora local.

**Motivo:** reduce el peso del bundle y los cálculos necesarios son acotados.

**Consecuencia:** los horarios son locales al dispositivo. Un cambio de zona
horaria o de hora del sistema afecta la interpretación, igual que en un reloj.

## 9. IndexedDB es la fuente de verdad

**Decisión:** circuitos, dispositivos, ajustes y metadatos se guardan en
IndexedDB. No se usa `localStorage` para los datos de la app.

**Motivo:** soporta estructuras, transacciones y capacidades mayores, y es
adecuado para una PWA offline.

**Consecuencia:** la UI lee primero de IDB. La red es una actualización, no un
requisito para pintar.

## 10. Respaldo local para el primer arranque

**Decisión:** `src/data/fallbackSchedules.ts` contiene una copia de los datos
oficiales iniciales. Se usa solo cuando IDB está vacío y falla la descarga.

**Motivo:** permite abrir la app por primera vez sin red o con una respuesta
inválida del servidor.

**Consecuencia:** el respaldo y `public/schedules.json` deben mantenerse
sincronizados; `dataConsistency.test.ts` compara ambos archivos completos. El
respaldo no sustituye al JSON oficial en cargas posteriores.

## 11. Sincronización condicionada por `updatedAt`

**Decisión:** un archivo remoto solo se aplica si su `updatedAt` es posterior al
guardado localmente.

**Motivo:** evita que una caché vieja del navegador o un despliegue atrasado
pisen datos más recientes.

**Consecuencia:** si se publican cambios en los horarios sin aumentar
`updatedAt`, la app los ignorará. La comparación se hace igual con la fuente
que el usuario configure en Ajustes.

## 12. Los circuitos oficiales protegidos se convierten en personales

**Decisión:** editar un circuito oficial guarda una copia con `source: "user"` y
el mismo ID. La fusión remota descarta el circuito oficial con ese ID y conserva
la copia del usuario. Los circuitos oficiales sin editar no se pueden borrar.

**Motivo:** el usuario debe poder corregir su horario sin que una actualización
remota borre sus cambios, pero sin perder la posibilidad de restaurar el
circuito original mediante un respaldo.

**Consecuencia:** la sincronización nunca sobrescribe un circuito personal.

## 13. `schedules.json` usa Stale-While-Revalidate

**Decisión:** el shell se precachea, pero el JSON de horarios se sirve con
`StaleWhileRevalidate` en la caché `official-schedules`.

**Motivo:** la app debe abrir rápido y funcionar offline. El JSON puede
actualizarse en segundo plano sin bloquear la primera pintura.

**Consecuencia:** puede mostrarse la versión anterior durante una carga; la
siguiente carga suele recibir la actualización. Es un compromiso aceptado.

## 14. Los avisos son best-effort

**Decisión:** los recordatorios se programan mediante mensajes al Service
Worker y un temporizador de respaldo en la página. El SW persiste el recordatorio
en Cache Storage para intentar restaurarlo cuando vuelve a despertar. No hay
backend push.

**Motivo:** el proyecto no tiene servidor y se quiere mantener todo local.

**Consecuencia:** el sistema operativo puede retrasar o cancelar el aviso si la
PWA está cerrada. No se promete una entrega exacta. La app no muestra avisos
retroactivos si el momento programado ya pasó.

## 15. Navegación por hash y CSS puro

**Decisión:** se usa un router propio con `location.hash`, iconos SVG inline y
CSS puro. No se instalan React Router, Tailwind ni una librería de iconos.

**Motivo:** reducir el peso del bundle inicial y permitir despliegue estático
sin rewrites. Las pantallas secundarias se cargan con `React.lazy`; Inicio queda
en el chunk inicial para pintar de inmediato.

**Consecuencia:** las URLs tienen la forma `#/dispositivos`; los enlaces
profundos funcionan sin configuración especial del servidor.

## 16. Accesibilidad y uso en gama baja

**Decisión:** la interfaz parte de 320 px, usa botones de al menos 44 × 44 px,
texto grande, foco visible, enlace “Saltar al contenido”, roles y etiquetas
ARIA donde aportan información, y respeta `prefers-reduced-motion`.

**Motivo:** el caso de uso incluye teléfonos de gama baja, luz exterior y
personas que necesitan alto contraste.

**Consecuencia:** los temas claro, oscuro y sistema comparten las mismas
variables CSS para mantener el contraste.

## 17. Pruebas del motor puro

**Decisión:** la lógica de horarios se concentra en `src/lib/schedule.ts` y se
prueba con Vitest sin DOM ni navegador. Los 32 tests cubren ventanas normales,
cruces de medianoche, fusión, fechas específicas, apagón activo, límites,
estimaciones y cuenta regresiva.

**Motivo:** es la parte con más riesgo lógico y la más fácil de romper al
cambiar la UI.

**Consecuencia:** los cambios en la semántica de horarios deben actualizar los
tests y este documento.

## 18. Dispositivos por catálogo y selección en dos pasos

**Decisión:** en lugar de teclear los datos técnicos desde cero, se elige
categoría y modelo. El catálogo generado vive en `src/data/devices.generated.ts`
y se carga con `import()` dinámico; nunca entra en el JS inicial.

**Motivo:** la mayoría de usuarios no conoce la capacidad en Wh ni la potencia
de entrada de su equipo. Un catálogo reduce errores, permite añadir un iPhone 14
en tres toques y mantiene la app usable sin conexión.

**Consecuencia:** al guardar se copian `capacityWh`/`capacityMah`,
`chargerWatts` y `efficiency` al `Device`, y se conserva `presetId` solo como
metadato de origen. Actualizar el catálogo no modifica dispositivos ya guardados.
El catálogo tiene 1.003 equipos y una única copia en el chunk bajo demanda. Los
ajustes técnicos (capacidad en mAh/Wh, cargador y eficiencia) siguen disponibles
dentro de `<details>` «Ajustes avanzados», cerrado por defecto tras añadir un
modelo. El presupuesto de JS inicial se fija en 90 kB gzip.

## 19. Búsqueda del circuito por punto más cercano

**Decisión:** `public/geo/circuits-points.json` contiene ~6.530 puntos con
`lat`, `lng`, `circuitId`, `circuitName`, `municipality` y `province`. La app
busca el más cercano con la fórmula de Haversine en `src/lib/circuitLookup.ts`
(sin dependencias) y acepta el resultado solo si está a **15 km o menos**. El
fetch es perezoso: se dispara al abrir el mapa, el buscador o pulsar «Usar mi
ubicación», nunca en el arranque, y se guarda en una caché en memoria. El
buscador por nombre, municipio, provincia o ID (`src/lib/circuitSearch.ts`) es el
camino principal sin conexión y la alternativa accesible al mapa.

**Motivo:** es más robusto y barato que mantener polígonos por provincia: los
puntos ya existen, funcionan en todo el país y un cálculo Haversine sobre 6.530
entradas es instantáneo en gama baja. No se inventan geometrías.

**Consecuencia:** las páginas usan Leaflet solo en su chunk lazy. El JSON de
puntos no se precachea (pesa ~894 kB); el Service Worker lo guarda con
`CacheFirst` la primera vez que se usa, así que la segunda búsqueda funciona sin
conexión. Si el `circuitId` encontrado no existe todavía en los horarios, se
crea un registro `placeholder` sin ventanas de luz, que Inicio muestra como
**SIN DATOS** y que los datos futuros pueden reemplazar automáticamente.

## 20. Fuente de horarios configurable en tiempo de ejecución

**Decisión:** la fuente de horarios se resuelve en `src/lib/api.ts` con esta
precedencia: URL HTTPS guardada por el usuario en Ajustes, `VITE_SCHEDULES_URL`
fijada al compilar y `schedules.json` empaquetado. Ajustes permite guardar la
URL y comprobar la actualización a mano; el estado de la última comprobación se
muestra en la misma tarjeta.

**Motivo:** en el APK no se puede cambiar una variable de entorno sin recompilar.
Una URL guardada en IndexedDB permite publicar horarios nuevos y que el mismo
APK los descargue. Mantener la variable de entorno sirve para despliegues web
que quieran fijar una fuente por defecto.

**Consecuencia:** solo se aceptan URLs HTTPS (o HTTP en localhost), sin
credenciales embebidas. El servidor remoto debe permitir CORS. La URL viaja en
los respaldos y la descarga sigue condicionada por `updatedAt`. Como el Service
Worker solo cachea el `schedules.json` del mismo origen, una fuente externa
depende de IndexedDB y de la red; nunca bloquea la pintura inicial.

## 21. Filtro por provincia y municipio en el buscador

**Decisión:** el script de descarga conserva `provinceName` de la API y el
buscador expone filtros encadenados de provincia y municipio. El filtro se
aplica a cada punto **antes** de deduplicar circuitos.

**Motivo:** un mismo circuito puede tener puntos en varios municipios (por
ejemplo, `1233` aparece en San Juan y Martínez, Guane y Sandino). Si se
deduplicara primero, el circuito podría quedar asociado a un solo municipio y
desaparecer al filtrar por otro de sus puntos. Filtrar por punto y deduplicar
después mantiene el resultado correcto y permite buscar por provincia sin
inventar polígonos.

**Consecuencia:** `listMunicipalities(points, province)` limita las opciones al
cambiar de provincia. El texto de búsqueda incluye nombre, municipio, provincia
e ID. El JSON crece un poco (~894 kB), pero sigue fuera del precache.

## 22. Widget de Android sin JavaScript en segundo plano

**Decisión:** la PWA calcula las transiciones de estado de los próximos ~31 días
(`src/lib/widgetSnapshot.ts`) y las envía a un plugin Capacitor
(`CircuitWidgetPlugin`). El widget nativo lee las transiciones de
SharedPreferences, pinta el estado actual y la cuenta regresiva, y programa con
`AlarmManager` el siguiente cambio. Un receptor rearma la alarma al reiniciar,
cambiar la hora/zona horaria, actualizar el APK o conceder alarmas exactas.

**Motivo:** un App Widget no puede ejecutar la lógica TypeScript de horarios con
la app cerrada. Entregar las transiciones por adelantado evita duplicar el motor
de ventanas en Java y mantiene una única fuente de verdad. Programar una alarma
por cambio es más barato y fiable que un `updatePeriodMillis` periódico.

**Consecuencia:** si no hay horario, el widget muestra **SIN DATOS**. Si se
agotan las transiciones (más de ~31 días sin abrir la app), muestra
**ACTUALIZA** en lugar de afirmar un estado obsoleto. Sin permiso de alarmas
exactas el refresco puede retrasarse. Un cambio de zona horaria no recalcula las
transiciones hasta que se vuelve a abrir la app. La notificación fija reutiliza
las mismas transiciones y la misma alarma. La cuenta regresiva se pinta con
`Chronometer` (widget y notificación), así que avanza sola sin alarmas por
minuto.

## 23. Notificación fija de Android

**Decisión:** `CircuitNotification` publica una notificación `ongoing` en el
canal `circuit_status`, con importancia baja (sin sonido), el estado actual y la
cuenta regresiva. Se activa con un interruptor propio en Ajustes, independiente
de los recordatorios de apagón, y se actualiza con la misma alarma que el widget.
Se cancela al desactivarla o al quedarse sin circuito.

**Motivo:** F7 pide ver el estado sin abrir la app. El widget cubre la pantalla de
inicio, pero la notificación fija está disponible desde cualquier pantalla.
Separarla de `notificationsEnabled` evita mezclar dos expectativas: una
notificación es informativa y permanente; la otra es un aviso puntual antes de un
apagón. La cuenta regresiva usa `Chronometer` en Android 7.0 o superior y texto
estático en versiones anteriores.

**Consecuencia:** requiere `POST_NOTIFICATIONS` en Android 13 o superior. Si el
permiso se deniega, la app lo avisa en Ajustes y no publica nada. Sin alarmas
exactas el texto puede retrasarse unos minutos. No hay servicio en primer plano
ni se ejecuta JavaScript con la app cerrada.

## 24. Teselas offline dentro de la política de OpenStreetMap

**Decisión:** el Service Worker cachea con `CacheFirst` las teselas de OSM que el
usuario ya ha visto (`osm-tiles`, máximo 300 entradas y 30 días). No se descargan
zonas completas ni se precargan teselas alrededor del circuito.

**Motivo:** la política de uso de teselas de OpenStreetMap prohíbe la descarga
masiva y el prefetch. Cachear lo ya visitado es el máximo compatible sin un
proveedor propio y cubre el caso real de F10: volver a ver sin conexión una zona
que ya se consultó.

**Consecuencia:** una zona nunca visitada no estará disponible offline. Para
precargar zonas haría falta un proveedor de teselas con condiciones que lo
permitan o teselas propias; queda fuera del alcance de esta entrega. La interfaz
explica que el mapa se descarga de OSM y la caché se limita para no crecer sin
control.

## Futuro (no implementado)

- Backend opcional con notificaciones push reales.
- Sincronización entre dispositivos y cuentas.
- Editor de fechas específicas más avanzado.
- Pruebas E2E con Playwright y auditoría automatizada de accesibilidad.
