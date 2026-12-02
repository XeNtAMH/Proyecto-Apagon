# CONTINUAR — Rotación de Circuitos

Fecha de corte: 2026-12-01
Estado: **entrega funcional y verificada**. La PWA compila, pasa 127 tests y
abre sin conexión después de una primera carga.

Este archivo es un traspaso breve. La documentación principal está en
`README.md` y las justificaciones de diseño en `DECISIONS.md`.

## Comandos

```powershell
npm install
npm run typecheck
npm test
npm run build
npm run preview
npm run geo:points   # opcional: actualiza los puntos de circuitos
```

Para compilar el APK:

```powershell
npm run build
npx cap sync android
$env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
cd android
.\gradlew.bat assembleDebug
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Se necesita
JDK 21 (el `java` del sistema puede ser 1.8). El proyecto fija Build Tools
35.0.0 y compila Kotlin en proceso para tolerar rutas con «ñ» en Windows.

Para la PWA completa se debe usar `build` + `preview`, no `npm run dev`. El
Service Worker está desactivado en desarrollo a propósito.

## Verificado

- `npm run typecheck`: app y Service Worker sin errores.
- `npm test`: **127 tests en 11 archivos** con `TZ=America/Havana` como en el CI
  (125 en local, porque los 2 de cambio de horario se omiten sin esa variable):
  32 de horarios, 22 de validación, 18 de búsqueda de equipos, 11 de
  circuitos/Haversine, 14 del buscador de circuitos, 5 de la instantánea del
  widget, 7 del catálogo anterior, 7 de la fuente de horarios, 4 del plan de
  carga, 3 de compartir horario y 4 de coherencia de datos.
- `npm run build`: correcto; JS inicial 67.57 kB gzip (límite 90 kB).
- Chunks bajo demanda verificados: Dispositivos (5.03 kB gzip), Mi circuito
  (5.00 kB), catálogo de dispositivos (15.73 kB), Circuito (4.22 kB) y Ajustes
  (4.96 kB). La PWA los precachea, así que siguen disponibles offline. Leaflet
  (43.48 kB gzip + 6.46 kB CSS) queda fuera del bundle inicial y del precache:
  solo se descarga al abrir «Buscar en el mapa».
- Precache: 29 entradas (538.12 KiB). Los 6.530 puntos de
  `circuits-points.json` no se precachean; el Service Worker los guarda en
  `CacheFirst` al abrir el mapa o el buscador. Las teselas de OSM ya vistas usan
  una caché aparte (máximo 300, 30 días).
- Datos de ejemplo coherentes: los IDs `1233`, `1242` y `1227` de
  `public/schedules.json` existen en `circuits-points.json`, con el mismo nombre,
  municipio y provincia. `src/data/fallbackSchedules.ts` es idéntico al JSON publicado.
  El test `src/data/dataConsistency.test.ts` comprueba ambas cosas.
- Prueba real con Service Worker controlando la página:
  - recarga offline del shell y de las rutas;
  - IndexedDB con los 3 circuitos de ejemplo;
  - banner “Sin conexión”;
  - navegación y datos guardados disponibles.
- APK de depuración compilado con JDK 21, AGP 8.7.2 y Build Tools 35.0.0
  (~5,2 MB). Incluye el widget, la notificación fija, `CircuitWidgetBootReceiver`
  y `RECEIVE_BOOT_COMPLETED`. **Pendiente probarlo en un teléfono físico.**
- Comprobación a 320 px sin desbordamiento horizontal.
- `npm audit --omit=dev`: 0 vulnerabilidades de producción.

Las vulnerabilidades que informa la instalación están en dependencias de
desarrollo. No ejecutar `npm audit fix --force` sin revisar los cambios de
versión.

## Dónde tocar cada cosa

- Lógica de horarios, ventanas, apagones y estimaciones:
  `src/lib/schedule.ts` y `src/lib/schedule.test.ts`.
- Persistencia IndexedDB: `src/lib/db.ts`.
- Estado global y sincronización: `src/store/useAppStore.ts`.
- Horarios de ejemplo: `public/schedules.json` y, para el primer arranque
  offline, `src/data/fallbackSchedules.ts` (deben ser idénticos). Para una
  fuente real: Ajustes > Fuente de horarios (URL HTTPS guardada en IndexedDB) o
  `VITE_SCHEDULES_URL` al compilar. La precedencia se resuelve en
  `src/lib/api.ts` y se prueba en `api.test.ts`.
- Búsqueda de circuitos: `src/lib/circuitSearch.ts` y
  `src/pages/MiCircuito.tsx` (texto y filtros por provincia/municipio).
- Puntos cercanos y Haversine: `src/lib/circuitLookup.ts` (radio de 15 km).
- Descarga de puntos: `scripts/download-circuits.mjs` (`npm run geo:points`).
- Validación de respaldos y horarios: `src/lib/validation.ts` y su test.
- Respaldo automático antes de importar y avisos de alarmas exactas:
  `src/pages/SettingsPage.tsx`.
- Catálogo de equipos: `catalog/raw`, `catalog/build.mjs`,
  `src/data/devices.generated.ts`, `src/lib/deviceCatalog.ts` y
  `src/pages/DevicesPage.tsx`.
- Plan de carga multi-equipo: `src/lib/chargePlan.ts` y su test.
- Compartir horario: `src/lib/scheduleShare.ts` y su test.
- Historial «¿Hay luz ahora?»: almacén `reports` en `src/lib/db.ts`, estado en
  `src/store/useAppStore.ts` y tarjeta en `src/pages/HomePage.tsx`.
- Importar horarios oficiales a mano: `parseOfficialSchedules` en
  `src/lib/validation.ts`, `importOfficialSchedules` en el store y el selector de
  archivo en `src/pages/SettingsPage.tsx`.
- Aviso de nueva versión de la PWA: `src/main.tsx`, `src/App.tsx` y
  `registerType: 'prompt'` en `vite.config.ts`.
- Shell, navegación y error boundary: `src/App.tsx` y
  `src/components/ErrorBoundary.tsx`.
- Estilos y temas: `src/styles.css`.
- Service Worker, precache y avisos: `src/sw.ts` y
  `src/hooks/useOutageNotifications.ts`.
- PWA/manifest, CSP y tests: `vite.config.ts`, `public/icons/` e `index.html`.
- Widget y notificación de Android: `src/lib/widgetSnapshot.ts` (transiciones),
  `src/lib/androidWidget.ts` (puente), `src/hooks/useAndroidWidget.ts` (sync) y
  `android/app/src/main/java/com/guevara/rotacioncircuitos/CircuitWidget*.java`
  más `CircuitStatusSnapshot.java` y `CircuitNotification.java` (plugin, almacén,
  widget, estado compartido, notificación fija y receptor de arranque).
- CI: `.github/workflows/ci.yml`.

## Reglas que no conviene romper

1. Los intervalos JSON son ventanas **con luz**, no apagones.
2. `inicio === fin` significa 24 horas con luz; se calcula con `addLocalDays`,
   no con 24 h fijas.
3. Las ventanas nocturnas pertenecen al día declarado y terminan al siguiente.
4. Un horario sin ventanas es **SIN DATOS**, nunca «SIN LUZ». No presentar una
   ausencia de datos como un hecho sobre el suministro.
5. Al publicar horarios nuevos hay que aumentar `updatedAt`; si no, la app
   ignora el cambio.
6. Editar un circuito oficial crea una copia personal con `officialSnapshot` y
   permite «Restaurar horario oficial».
7. Los circuitos elegidos en el mapa o el buscador se marcan `placeholder`
   mientras no tengan horario; los datos oficiales pueden reemplazarlos.
8. IndexedDB es la fuente de verdad; la app debe pintar datos guardados antes
   de esperar red.
9. Los avisos locales son best-effort. En Android se programan 7; en la web no
   prometer entrega exacta con la aplicación cerrada.
10. Mantener el JS inicial por debajo de 90 kB gzip. Las páginas secundarias van
    con `React.lazy`; Leaflet y el catálogo, con `import()` dinámico.
11. La búsqueda de circuitos se hace por nombre, municipio, provincia e ID. Los
    filtros de provincia y municipio se aplican punto a punto antes de deduplicar
    circuitos, porque un circuito puede cubrir varios municipios.
12. La fuente de horarios sigue esta precedencia: URL guardada en Ajustes >
    `VITE_SCHEDULES_URL` > `schedules.json` empaquetado. Solo se acepta HTTPS
    (o HTTP en localhost) y nunca se aplican datos con `updatedAt` anterior.
13. Si se edita `public/schedules.json`, hay que copiar el mismo contenido a
    `src/data/fallbackSchedules.ts`; el test de coherencia falla si divergen.
14. El widget y la notificación fija no ejecutan JavaScript: reciben de la app
    transiciones absolutas (~31 días), las guardan en SharedPreferences y se
    repintan con AlarmManager. La cuenta regresiva es un `Chronometer`, no una
    alarma por minuto. Sin horario deben mostrar SIN DATOS; cuando se agotan las
    transiciones, ACTUALIZA. No afirmar un estado que ya no se puede garantizar.
15. La notificación fija es independiente de `notificationsEnabled`: una es
    informativa y permanente; la otra es un aviso puntual antes del apagón. No
    mezclar sus interruptores ni sus textos.
16. Las teselas de OSM solo se cachean cuando el usuario las ve. No añadir
    prefetch ni descargas de zonas: la política de OpenStreetMap lo prohíbe.

## Pendientes manuales opcionales

Nada bloquea la entrega. Antes de publicar conviene repetir en un dispositivo o
navegador real:

1. Probar permiso y recepción de una notificación programada a pocos minutos.
2. En Android, conceder alarmas exactas y permiso de ubicación, y probar GPS.
3. Instalar la PWA y confirmar el icono maskable en la pantalla de inicio.
4. Ejecutar Lighthouse en `npm run preview`.
5. Probar el despliegue real con HTTPS, especialmente el alcance de `sw.js`, la
   ruta `schedules.json` y `VITE_SCHEDULES_URL` si se publica en un
   subdirectorio.
6. Publicar un JSON de prueba con CORS y otra fecha `updatedAt`, configurarlo
   desde Ajustes > Fuente de horarios y confirmar que se aplica y que sobrevive
   a una recarga sin red. Repetirlo dentro del APK.
7. Añadir el widget de Android, comprobar estado y cuenta regresiva, reiniciar el
   teléfono y verificar que se repinta. Probar también sin permiso de alarmas
   exactas.
8. Activar la notificación fija, comprobar que se actualiza al cambiar el estado,
   que no se puede deslizar y que desaparece al desactivarla.

## Limitaciones conocidas

- Sin backend no hay push garantizado en segundo plano ni reporte comunitario:
  «¿Hay luz ahora?» es un historial local de este dispositivo.
- Los horarios incluidos son de ejemplo, no datos de la empresa eléctrica. Se
  pueden sustituir con `VITE_SCHEDULES_URL` o importando un JSON desde Ajustes.
- En Android, el APK lee los horarios empaquetados salvo que se configure una
  URL en Ajustes > Fuente de horarios (o `VITE_SCHEDULES_URL`) y haya red. La
  fuente remota debe permitir CORS.
- El widget y la notificación fija están implementados y compilan, pero no se han
  probado en un dispositivo real. Sin alarmas exactas Android puede retrasar el
  refresco; un cambio de zona horaria se corrige al abrir la app. Si pasan más de
  ~31 días sin abrirla, ambos muestran ACTUALIZA.
- Las teselas del mapa solo se ven sin conexión si ya se habían visitado. No se
  precargan zonas completas porque la política de OSM lo prohíbe; para eso haría
  falta un proveedor propio o con condiciones que lo permitan.
- SWR puede mostrar una actualización de horarios una carga tarde.
- La estimación de carga parte de batería vacía y es orientativa.
- No hay cuentas ni sincronización entre dispositivos.
- Los circuitos encontrados por GPS o buscador pueden no tener horario; se
  guardan como `placeholder` y se muestran como SIN DATOS hasta completarlos.
- La geolocalización requiere HTTPS (o localhost) y permiso del navegador; los
  errores se explican en lenguaje llano.
