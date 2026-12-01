import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { isNativeApp } from './lib/native';
import { useAppStore } from './store/useAppStore';
import './styles.css';

// En la web se registra el Service Worker. La actualización no se fuerza:
// cuando hay una versión nueva, la app muestra un aviso y el usuario decide
// cuándo recargar. En Android no se registra SW (el WebView sirve el APK).
if (!isNativeApp()) {
  let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null;

  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (!applyUpdate) return;
      useAppStore.getState().setUpdateReady(async () => {
        await applyUpdate?.(true);
      });
    },
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('No se encontró el elemento raíz de la aplicación.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
