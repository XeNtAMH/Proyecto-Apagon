# Rotación de Circuitos

PWA offline-first para consultar los horarios de apagón de cada circuito, ver
las próximas ventanas con luz y estimar cuánto puede cargarse un dispositivo
durante ellas. No tiene backend, cuentas, analítica ni publicidad: todos los
datos personales se guardan en el navegador.

## Funcionalidades

- Estado actual **CON LUZ / SIN LUZ / SIN DATOS** y cuenta regresiva en tiempo real.
  «SIN DATOS» significa que todavía no hay horario para el circuito: la app no
  lo presenta como un apagón.
- Próximo apagón y las siguientes ventanas de carga.
- Varios circuitos con horario semanal o con fechas específicas.
- «Mi circuito» con dos caminos: buscador por nombre, municipio o provincia (funciona sin
  conexión una vez cargados los puntos) y mapa Leaflet con geolocalización
  opcional. La búsqueda geográfica es local, con un radio de 15 km.
- Catálogo de dispositivos por categoría y modelo, con cálculo de carga para
  power banks, UPS, laptops y otros equipos. Si tienes varios guardados, Inicio
  propone un **plan de carga** que reparte la próxima ventana entre ellos.
- **Historial local «¿Hay luz ahora?»**: marcas si había luz o no, la app lo
  compara con el horario y resume los últimos 7 días. No se envía a internet.
- **Compartir horario** como texto por la hoja nativa del sistema (o copiarlo al
  portapapeles si no está disponible).
- Avisos locales configurables antes del apagón. En Android se programan hasta
  7 apagones encadenados.
- **Widget y notificación fija de Android**: muestran el estado actual y cuánto
  falta para el próximo cambio sin abrir la app. La PWA entrega con antelación
  las transiciones y ambos se actualizan con alarmas del sistema. Sin horario
  muestran **SIN DATOS**.
- **Fuente de horarios configurable**: en Ajustes puedes indicar una URL HTTPS
  con horarios publicados, comprobarla a mano y ver cuándo se actualizó. En
  Android permite actualizar los datos sin publicar un APK nuevo.
- Exportación e importación de todos los datos en JSON. Antes de importar se
  exporta automáticamente una copia de seguridad. También se puede importar un
  JSON de horarios oficiales desde Ajustes.
- Temas claro, oscuro y automático.
- Funcionamiento sin conexión después de la primera visita. Las teselas del mapa
  que ya has visto quedan en caché, con un límite pequeño y respetando la
  política de uso de OpenStreetMap (no se precargan zonas completas).
- Aviso de **nueva versión** de la PWA: no se recarga sola; el usuario decide
  cuándo actualizar.
- Interfaz usable desde 320 px, con controles de al menos 44 × 44 px.

## Stack

- React 18 + TypeScript.
- Vite 7.
- Zustand para el estado global.
- IndexedDB mediante `idb`.
- Vitest para el motor de horarios, la validación de respaldos, el catálogo, la
  búsqueda de circuitos y la búsqueda Haversine.
- `vite-plugin-pwa` con `injectManifest` y Workbox.
- CSS puro, sin framework de estilos ni librería de iconos.

## Requisitos

- Node.js 20.19 o superior (también se admite Node 22.12+). El proyecto se
  verificó con Node 24.15 y npm 11.12.
- Un navegador moderno con JavaScript, IndexedDB y Service Worker.

## Inicio rápido

```powershell
npm install
npm run dev
```

Abre la URL que muestra Vite. Durante el desarrollo el Service Worker está
desactivado a propósito (`devOptions.enabled: false`), por lo que la app no
será offline y las notificaciones programadas no podrán probarse igual que en
producción.

Para probar la PWA completa:

```powershell
npm run build
npm run preview
```

Abre `http://localhost:4173`, carga la página una vez y después prueba recargar
sin conexión desde DevTools > Network > Offline.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo sin Service Worker. |
| `npm run typecheck` | Comprueba la app y el Service Worker con TypeScript. |
| `npm test` | Ejecuta los tests una vez. |
| `npm run test:watch` | Ejecuta Vitest en modo interactivo. |
| `npm run build` | Typecheck y build de producción con la PWA. |
| `npm run catalog:build` | Regenera `src/data/devices.generated.ts` desde `catalog/raw` (única copia del catálogo). |
| `npm run geo:points` | Descarga y valida `public/geo/circuits-points.json`; aborta si el resultado empeora. |
| `npm run preview` | Sirve el contenido de `dist/` para probar la PWA. |

## Cómo se interpretan los horarios

Los intervalos del JSON representan **ventanas CON LUZ**, no apagones. La app
calcula el apagón como el tiempo restante entre dos ventanas.

- `{"start":"10:30","end":"14:00"}`: hay luz de 10:30 a 14:00.
- `{"start":"22:00","end":"02:00"}`: la ventana empieza el día declarado y
  termina al día siguiente.
- `{"start":"00:00","end":"00:00"}`: hay luz durante 24 horas.
- Una lista vacía significa que ese día no hay ninguna ventana de luz conocida.
- Las ventanas solapadas o consecutivas se fusionan automáticamente.

El horario semanal usa las claves `monday` a `sunday`. También se admite una
lista de fechas específicas:

```json
[
  {
    "date": "2026-11-14",
    "intervals": [{ "start": "08:00", "end": "12:00" }]
  }
]
```

Todas las horas se interpretan en la zona horaria local del dispositivo.

## Datos de horarios

`public/schedules.json` contiene **tres circuitos de ejemplo** y está marcado con
`"demo": true`. Sus IDs (`1233`, `1242`, `1227`) coinciden con puntos reales de
`public/geo/circuits-points.json`, de modo que el buscador y el mapa llevan a
horarios que existen. Aun así, los horarios son inventados: la app los etiqueta
como «ejemplo» y no como «oficial».

Para publicar horarios reales:

1. Sirve un JSON con el mismo formato en una URL HTTPS (GitHub Pages, Netlify,
   un bucket estático…) **con CORS habilitado**.
2. En la app, abre Ajustes > Fuente de horarios y pega la URL. También puedes
   compilar con `VITE_SCHEDULES_URL`. La URL guardada tiene prioridad sobre la
   compilada y, si no hay ninguna, se usa el `schedules.json` empaquetado.
3. En Android la URL guardada sí se descarga con red: permite actualizar los
   horarios sin instalar un APK nuevo. Sin conexión se conservan los datos de
   IndexedDB.
4. Mantén estable el `id` de cada circuito. Ese ID relaciona los datos con
   IndexedDB y con los puntos del mapa.
5. Actualiza `updatedAt` a una fecha ISO 8601 posterior. La app solo aplica
   datos remotos si son más recientes que los guardados.
6. Si cambias los datos de ejemplo, sincroniza también
   `src/data/fallbackSchedules.ts`; un test de coherencia comprueba que ambos
   archivos siguen siendo idénticos.

```powershell
# .env.local
VITE_SCHEDULES_URL=https://tu-usuario.github.io/horarios/schedules.json
```

Estructura mínima:

```json
{
  "version": 1,
  "updatedAt": "2026-11-20T12:00:00.000Z",
  "demo": false,
  "circuits": [
    {
      "id": "1233",
      "name": "PD 1081",
      "municipality": "San Juan y Martinez",
      "schedule": {
        "monday": [{ "start": "10:30", "end": "14:00" }],
        "tuesday": [],
        "wednesday": [],
        "thursday": [],
        "friday": [],
        "saturday": [],
        "sunday": []
      }
    }
  ]
}
```

Al editar un circuito oficial, la app crea una copia personal
(`source: "user"`) y guarda el original en `officialSnapshot`. Las
actualizaciones oficiales no sobrescriben esa copia, pero el botón «Restaurar
horario oficial» permite volver al último horario publicado. Los circuitos
oficiales originales no se pueden borrar; los creados por el usuario, sí.

Los circuitos elegidos en el mapa o el buscador se guardan como
`source: "placeholder"` mientras no tengan horario. Cuando lleguen datos
oficiales con ese mismo ID, se reemplazan automáticamente.

## Persistencia y sincronización

- IndexedDB `rotacion-circuitos` es la fuente de verdad local.
- En el primer arranque sin datos se intenta descargar el JSON; si falla, se
  usa el respaldo incluido en el bundle.
- Los datos ya guardados se pintan primero y la descarga se hace en segundo
  plano.
- La URL de la fuente remota se guarda en los ajustes de IndexedDB y viaja en
  los respaldos. Las direcciones sin HTTPS se rechazan (salvo localhost).
- La sincronización se reintenta al recuperar conexión, al volver a la pestaña
  y cada 6 horas. Ajustes > Fuente de horarios permite comprobarla a mano y
  muestra el último error o la última comprobación correcta.
- `schedules.json` se cachea con Stale-While-Revalidate. Por eso puede aparecer
  una versión anterior durante una carga y actualizarse en la siguiente.
- Los ajustes se guardan en la misma base de datos; no se usa `localStorage`
  para los datos de la app.

## Dispositivos

Añadir un dispositivo empieza por **buscar**, no por saber cómo se llama el
equipo. La pantalla está pensada para quien no distingue un «power bank» de un
«SAI»:

- Un buscador global que acepta marca y modelo («Samsung A03»), el nombre de
  todos los días («celular», «batería», «abanico», «bombillo», «no break»,
  «bocina»), plurales, tildes y números con o sin separador de miles («20000»
  encuentra «20.000 mAh»). Los resultados se agrupan por tipo de equipo.
- Debajo del buscador están los 12 tipos con una explicación en palabras llanas
  y ejemplos («Abanico · Ventilador recargable o de camping»). Es el camino para
  quien no sabe qué es su equipo: no hay que adivinar la categoría.
- Dentro de un tipo hay filtro por marca y la opción «No sé cuál es», que usa
  valores conservadores y avisa de que son estimados.
- El catálogo son 1.003 equipos en `src/data/devices.generated.ts`, generado
  desde `catalog/raw` con `npm run catalog:build`. Es una única copia: se carga
  bajo demanda en un chunk aparte (`src/lib/deviceCatalog.ts`), nunca en el JS
  inicial ni en una descarga paralela.
- Como el catálogo viaja en ese chunk, funciona en el primer arranque sin red y
  no hay un `devices.json` separado que pueda desincronizarse.
- Al guardar se copian capacidad, potencia y eficiencia al dispositivo, junto
  con `presetId` como metadato de origen. Cambiar el catálogo no altera equipos
  ya guardados.
- Los ajustes técnicos (capacidad en mAh/Wh, cargador y eficiencia) están en
  «Ajustes avanzados», cerrado por defecto tras añadir un modelo.
- iPhone 14 se puede añadir en tres toques: Añadir dispositivo → buscar
  «iPhone 14» → tocar el resultado.

La búsqueda vive en `src/lib/deviceSearch.ts` (funciones puras, con tests) y los
textos de cada tipo en `src/lib/deviceCategories.ts`. `src/data/devicePresets.ts`
es el catálogo anterior de 40 presets: ya no lo usa la interfaz y se conserva
solo como referencia.

## Mi circuito y ubicación

La ruta `#/mi-circuito` ayuda a identificar el circuito sin saber su código.
Hay dos formas de elegir y la selección se guarda en IndexedDB:

- **Buscar por nombre, municipio o provincia**: buscador sobre
  `public/geo/circuits-points.json` con normalización de tildes, mayúsculas y
  plurales. Incluye filtros encadenados por provincia y municipio (elegir una
  provincia limita la lista de municipios) y funciona con lector de pantalla;
  es la alternativa accesible al mapa y la más útil sin conexión. El filtro se
  aplica a cada punto antes de deduplicar circuitos, así que un circuito que
  cubre varios municipios aparece al buscar cualquiera de ellos.
- **Buscar en el mapa**: Leaflet se importa dinámicamente solo al abrir esta
  opción (`import('leaflet')`) y no entra en el precache. Al tocar el mapa o
  pulsar «Usar mi ubicación actual» se busca el circuito más cercano con la
  fórmula de Haversine escrita en TypeScript.
- La descarga de `public/geo/circuits-points.json` (~6.530 puntos y 1.283
  circuitos en 16 provincias) es perezosa: solo al abrir el mapa o el buscador, nunca en el
  arranque. El Service Worker la guarda con `CacheFirst` para las siguientes
  búsquedas sin conexión.
- El radio máximo es de **15 km**. Si el punto más cercano está más lejos, se
  pide acercar el mapa o usar el buscador. No hay umbral de 5 km ni búsqueda de
  direcciones con Nominatim.
- Al guardar se persiste el `circuitId` en IndexedDB y se vuelve a Inicio. Si
  los horarios todavía no incluyen ese circuito, se crea un registro
  `placeholder` sin ventanas de luz; Inicio muestra **SIN DATOS** (no «SIN LUZ»)
  y ofrece un enlace para editar el horario.
- La búsqueda y el cálculo de distancia son locales: las coordenadas no se
  envían a ningún servidor propio. Las teselas del mapa sí se descargan de
  OpenStreetMap, que ve la zona aproximada y la IP. La app lo explica en la
  pantalla y muestra la atribución de los datos.

## Fuentes de datos

- **Puntos, municipios y provincias de circuitos**:
  `https://circuitos.masvoces.net/api/points`, extraídos con
  `npm run geo:points` (20 nov 2026). El script valida coordenadas, descarta
  `(0,0)` y aborta si una provincia falla o el total cae más de un 20 %.
  Revisa los términos de la fuente antes de redistribuir los datos.
- **Horarios**: los de `public/schedules.json` son de ejemplo, creados para la
  demo. No proceden de la empresa eléctrica.
- **Mapa**: teselas de OpenStreetMap, sujetas a su política de uso. La
  atribución aparece en el mapa y al pie de «Mi circuito».
- **Catálogo de equipos**: `catalog/raw`, compilado con
  `npm run catalog:build`.

## Respaldo

Ajustes > Respaldo de datos permite exportar un JSON con circuitos,
dispositivos, preferencias y la fecha de última actualización. Antes de
importar, la app **exporta automáticamente** una copia de los datos actuales y
después reemplaza todo en una única transacción de IndexedDB. El archivo no se
envía a ningún servidor.

Los respaldos se validan con límites estrictos (500 circuitos, 500
dispositivos, 24 intervalos por día, 366 fechas). Si un archivo trae tipos
incorrectos, se rechaza antes de guardarse. Si aun así algo falla al renderizar,
un *error boundary* ofrece «Volver a Inicio», «Exportar respaldo» y
«Restablecer datos».

## Notificaciones

La app solicita permiso en el momento de activar los avisos.

- **Android (APK)**: se programan hasta 7 avisos encadenados con IDs distintos
  (`1001` a `1007`). Se vuelven a programar al abrir la app o al volver a primer
  plano. En Android 14+ la app comprueba el permiso de alarmas exactas y ofrece
  un botón para concederlo; sin él, el sistema puede retrasar los avisos.
  Abre la app al menos una vez al día para mantener la tanda actualizada.
- **Web**: el aviso se programa en el Service Worker y se deja un temporizador
  de respaldo en la pestaña abierta. Es **best-effort**: sin la pestaña abierta
  el navegador puede no despertar el Service Worker a la hora exacta. Se avisa
  de ello en Ajustes.
- No hay servidor de notificaciones push.
- Nunca se muestra un aviso retroactivo si ya pasó el momento previsto.

## Widget de Android

El APK incluye un widget de pantalla de inicio con el circuito elegido:

- Muestra **CON LUZ**, **SIN LUZ**, **SIN DATOS** o **ACTUALIZA**, y debajo
  cuánto falta para el próximo cambio. La cuenta regresiva usa el cronómetro del
  sistema, así que avanza sin despertar la app cada minuto.
- La app calcula y envía al nativo las transiciones de los próximos ~31 días
  (`src/lib/widgetSnapshot.ts`). El widget no ejecuta JavaScript: lee ese estado,
  se pinta y programa una alarma para el siguiente cambio
  (`CircuitWidgetProvider.java`).
- Al reiniciar el teléfono, cambiar la hora/zona horaria, actualizar el APK o
  conceder alarmas exactas, un receptor vuelve a pintar y reprogramar
  (`CircuitWidgetBootReceiver.java`). Sin permiso de alarmas exactas Android
  puede retrasar el refresco.
- Si el horario no tiene ventanas, muestra **SIN DATOS**. Si pasan más de ~31
  días sin abrir la app, muestra **ACTUALIZA** en vez de afirmar un estado que ya
  no puede garantizar.
- Tocar el widget abre la app.

La **notificación fija** es independiente del widget y de los recordatorios de
apagón. Se activa en Ajustes > Estado en la barra de notificaciones y muestra el
mismo estado con una notificación permanente que no se puede deslizar. La cuenta
regresiva también es un cronómetro del sistema. Se actualiza con la misma alarma
y requiere el permiso de notificaciones en Android 13 o superior. Si no hay
circuito o se desactiva, desaparece.

Para compilar el APK:

```powershell
npm run build
npx cap sync android
$env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
cd android
.\gradlew.bat assembleDebug
```

El resultado queda en `android/app/build/outputs/apk/debug/app-debug.apk`. El
proyecto fija Build Tools 35.0.0 y usa los espejos Maven ya declarados en
`android/build.gradle`; también los inyecta en los módulos de Capacitor para que
el build funcione donde Google Maven no está disponible.

## Compartir, historial y plan de carga

- **Compartir horario**: en Circuito, el botón «Compartir horario» genera un
  texto con el nombre, el municipio y las ventanas con luz. Usa la hoja nativa
  (`navigator.share`) y, si no existe o falla, copia el texto al portapapeles. No
  se envía nada a un servidor propio.
- **¿Hay luz ahora?**: en Inicio puedes marcar «Hay luz» o «Se fue la luz». Se
  guarda un historial local de hasta 200 avisos en IndexedDB (almacén `reports`),
  se compara el último con el horario y se resumen los últimos 7 días. No hay
  backend ni reporte comunitario: es tu historial personal.
- **Plan de carga**: si hay dos o más dispositivos guardados, Inicio reparte la
  próxima ventana entre ellos. Ordena primero los que terminan antes y muestra
  los minutos asignados y el porcentaje estimado. Es una recomendación; la
  potencia real del enchufe puede ser menor.

## Actualizaciones de la PWA

El Service Worker usa `registerType: 'prompt'`. Cuando hay una versión nueva, la
app muestra un banner «Hay una versión nueva disponible» con «Recargar» o
«Ahora no»; no fuerza la recarga de una pestaña abierta. En Android el WebView
sirve el contenido del APK, así que las novedades llegan al instalar un APK
nuevo, no por este banner.

## Estructura del proyecto

```text
.github/workflows/ci.yml  Typecheck, tests y build en cada push/PR
catalog/
  raw/                   Equipos de origen (JSON por familia)
  build.mjs              Genera src/data/devices.generated.ts
public/
  favicon.svg
  geo/circuits-points.json  Puntos, municipios y provincias de circuitos
  icons/                 Iconos normales y maskable de la PWA
  schedules.json         Horarios de ejemplo (demo: true)
scripts/
  download-circuits.mjs  Descarga y valida los puntos de circuitos
src/
  components/            Iconos SVG, navegación inferior y error boundary
  data/                  Respaldo de horarios y catálogo generado + tests de datos
  hooks/                 Tema, ruta, conexión, instalación, avisos y widget
  lib/                   Horarios, fechas, IDB, validación, API, búsqueda de
                         circuitos, plan de carga, compartir, backups, widget y catálogo
  pages/                 Inicio, Circuito, Mi circuito, Dispositivos y Ajustes
  store/                 Estado global con Zustand
  App.tsx                Shell, hidratación, banner de versión y navegación
  main.tsx               Montaje de React y registro del Service Worker
  styles.css             Sistema visual responsive y temas
  sw.ts                  Service Worker con precache, SWR y caché de teselas
  types.ts               Contratos de datos
  vite-env.d.ts          Tipos de Vite/PWA y de VITE_SCHEDULES_URL
android/app/src/main/java/com/guevara/rotacioncircuitos/
  CircuitWidgetPlugin.java     Puente Capacitor → almacén del widget
  CircuitWidgetStore.java      SharedPreferences compartidas
  CircuitWidgetProvider.java   Pintado y alarmas del widget
  CircuitStatusSnapshot.java   Estado compartido por widget y notificación
  CircuitNotification.java     Notificación fija con el estado actual
  CircuitWidgetBootReceiver.java  Rearme tras reinicio/cambio de hora
index.html
vite.config.ts           Build, tests, CSP y manifest PWA
tsconfig.json
tsconfig.sw.json
```

## Verificación realizada

- `npm run typecheck`: correcto para la app y el Service Worker.
- `npm test`: **127 tests en 11 archivos** con `TZ=America/Havana` como en el
  CI (125 en local; los 2 de cambio de horario se omiten sin esa variable):
  - `schedule.test.ts`: 32 con `TZ=America/Havana` (30 en local: ventanas,
    medianoche, «sin datos», apagones encadenados, carga, formato y 2 de DST).
  - `validation.test.ts`: 22 (tipos hostiles, límites, duplicados, municipio,
    copia oficial, URL de la fuente de horarios y notificación fija).
  - `deviceSearch.test.ts`: 18.
  - `circuitLookup.test.ts`: 11 (incluye 4 de Haversine).
  - `circuitSearch.test.ts`: 14 (nombre, ID, provincia, municipio, tildes y plurales).
  - `widgetSnapshot.test.ts`: 5 (sin datos, ventanas normales, medianoche, orden y límite).
  - `devicePresets.test.ts`: 7.
  - `api.test.ts`: 7 (prioridad de fuentes, subdirectorios y HTTPS).
  - `chargePlan.test.ts`: 4 (orden, reparto y equipos inválidos).
  - `scheduleShare.test.ts`: 3 (texto semanal, sin datos y por fechas).
  - `dataConsistency.test.ts`: 4 (los IDs de `schedules.json` existen en los
    puntos, los nombres coinciden y el respaldo offline es idéntico).
- `npm run build`: correcto.
- JavaScript inicial: 210.18 kB minificado → **67.57 kB gzip**, por debajo del
  límite de 90 kB. Leaflet no forma parte del bundle inicial.
- Chunks bajo demanda: Leaflet 149.90 kB → **43.48 kB gzip** (CSS 6.46 kB gzip),
  catálogo de equipos 96.71 kB → 15.73 kB gzip, Dispositivos 16.20 kB → 5.03 kB
  gzip, Mi circuito 13.32 kB → 5.00 kB gzip, Circuito 12.90 kB → 4.22 kB gzip y
  Ajustes 16.17 kB → 4.96 kB gzip.
- Precache del Service Worker: 29 entradas (538.12 KiB). Leaflet, su CSS y los
  puntos de circuitos quedan fuera.
- Catálogo de equipos: 1.003 equipos en una única copia generada,
  `src/data/devices.generated.ts`, que viaja en el chunk bajo demanda.
- `public/geo/circuits-points.json`: 6.530 puntos, 1.283 circuitos y 16
  provincias (~894 kB). Se descarga al abrir el mapa o el buscador y el Service
  Worker lo guarda con `CacheFirst`. Las teselas de OSM que ya se han visto usan
  otra caché con límite de 300 entradas y 30 días.
- APK de depuración generado con JDK 21, AGP 8.7.2 y Build Tools 35.0.0
  (~5,2 MB). El manifiesto empaquetado incluye el widget, la notificación fija,
  el receptor de arranque y el permiso `RECEIVE_BOOT_COMPLETED`. **No se ha
  instalado en un teléfono físico**: falta comprobar el pintado, las alarmas, la
  notificación y el reinicio real.
- Recarga offline probada con Service Worker controlando la página: shell,
  circuitos, navegación y banner de conexión funcionan sin red.
- Sin desbordamiento horizontal comprobado a 320 px en Inicio, Circuito y
  Ajustes.
- `npm audit --omit=dev`: 0 vulnerabilidades de producción.

Vite muestra vulnerabilidades en dependencias de desarrollo. No se ha ejecutado
`npm audit fix --force` para no introducir cambios mayores sin revisión.

## Despliegue

Es una aplicación estática. Sirve `dist/` en cualquier hosting con HTTPS (el
Service Worker requiere HTTPS o `localhost`). No necesita rewrites de servidor
porque las rutas usan hash (`#/circuito`, `#/mi-circuito`, `#/dispositivos`,
`#/ajustes`). En el build se inyecta una CSP que permite solo scripts propios,
estilos propios/en línea y teselas de OpenStreetMap.

Si publicas horarios fuera de la app, define `VITE_SCHEDULES_URL` (HTTPS) antes
del build. Si no, el despliegue usa `schedules.json` de su propio directorio.

En Netlify o Vercel basta con:

- Build command: `npm run build`
- Output directory: `dist`

Para GitHub Pages bajo un subdirectorio, genera el build con la base
correspondiente:

```powershell
npm run build -- --base=/nombre-del-repo/
```

Después publica el contenido de `dist/`. Verifica que `schedules.json` y
`icons/` se sirven desde la misma base.

## Prueba manual recomendada antes de entregar

1. `npm run build` y `npm run preview`.
2. Recargar una vez para que el Service Worker tome el control.
3. DevTools > Application: comprobar precache, IndexedDB y
   `official-schedules`.
4. Activar Offline y hacer una recarga fuerte.
5. Probar cambio de circuito, guardado, recarga y exportación/importación.
6. Probar el buscador de circuitos por nombre, municipio, provincia e ID, con
   los filtros combinados, y el mapa sin conexión (debe avisar de que las
   teselas no se verán).
7. Publicar un JSON de prueba con otra fecha `updatedAt`, pegarlo en Ajustes >
   Fuente de horarios y comprobar que se aplica (o que avisa del error de CORS).
8. Probar la instalación y los avisos con permiso concedido. En Android,
   comprobar también el permiso de alarmas exactas y la ubicación.
9. Añadir el widget de Android a la pantalla de inicio, comprobar el estado y la
   cuenta regresiva, reiniciar el teléfono y verificar que se repinta.
10. Activar la notificación fija en Ajustes, comprobar que se actualiza al cambiar
    el estado y que desaparece al desactivarla.
11. Revisar Lighthouse y la consola sin errores.

## Limitaciones conocidas

- Los horarios incluidos son de ejemplo. La app no se conecta a la empresa
  eléctrica ni interpreta textos de Telegram/Facebook.
- En Android, el APK usa los horarios empaquetados hasta que se configure una
  URL en Ajustes > Fuente de horarios (o `VITE_SCHEDULES_URL` al compilar) y
  haya red. Sin esa fuente, la vía normal para actualizar la demo es publicar
  un APK nuevo.
- Los avisos locales no equivalen a push con un backend; en la web la entrega
  exacta en segundo plano depende del navegador y de que la app se abra.
- El cálculo de carga es orientativo: parte de batería vacía, usa 3.7 V cuando
  solo hay mAh y aplica 85 % de eficiencia por defecto.
- Los cambios en `schedules.json` pueden tardar una carga adicional en verse
  por el comportamiento SWR.
- No hay autenticación ni sincronización entre dispositivos.
- El widget y la notificación fija de Android están implementados y el APK
  compila, pero no se han probado en un dispositivo real. Sin permiso de alarmas
  exactas el sistema puede retrasar el refresco, y un cambio de zona horaria se
  corrige al volver a abrir la app. Si pasan más de ~31 días sin abrirla, ambos
  muestran **ACTUALIZA**.
- Las teselas del mapa solo están disponibles sin conexión si ya se habían visto
  antes. No se precargan zonas completas porque la política de OpenStreetMap lo
  prohíbe; haría falta un proveedor propio o con condiciones que lo permitan.
