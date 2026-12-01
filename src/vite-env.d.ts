/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /**
   * URL absoluta y opcional de un JSON de horarios publicado aparte. Si no se
   * define, la app usa `public/schedules.json` de su propio despliegue.
   */
  readonly VITE_SCHEDULES_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
