import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Icon } from './Icon';
import { saveBackupFile } from '../lib/backupFile';
import { resetDatabase } from '../lib/db';
import { toDateKey } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  busy: boolean;
  message: string | null;
}

/**
 * Red de seguridad para datos corruptos importados desde un respaldo.
 * Sin esto, un horario mal formado guardado en IndexedDB deja la app en
 * blanco en cada arranque y no hay forma de recuperarla desde la interfaz.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, busy: false, message: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[error-boundary]', error, info.componentStack);
    }
  }

  private handleGoHome = () => {
    window.location.hash = '#/';
    this.setState({ error: null, message: null });
  };

  private handleExport = async () => {
    try {
      const bundle = useAppStore.getState().createBackup();
      await saveBackupFile(
        `rotacion-circuitos-antes-de-restablecer-${toDateKey(new Date())}.json`,
        JSON.stringify(bundle, null, 2),
      );
      this.setState({ message: 'Respaldo exportado. Ya puedes restablecer los datos.' });
    } catch {
      this.setState({
        message:
          'No se pudo exportar el respaldo. Puedes restablecer igualmente, pero perderás los datos guardados.',
      });
    }
  };

  private handleReset = async () => {
    const confirmed = window.confirm(
      'Se borrarán todos los circuitos, dispositivos y ajustes de este dispositivo. Esta acción no se puede deshacer. ¿Continuar?',
    );
    if (!confirmed) return;

    this.setState({ busy: true, message: null });
    try {
      await resetDatabase();
      window.location.hash = '#/';
      window.location.reload();
    } catch {
      this.setState({
        busy: false,
        message: 'No se pudieron borrar los datos. Cierra la app y vuelve a intentarlo.',
      });
    }
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="splash error-boundary" role="alert">
        <span className="splash-mark">
          <Icon name="bolt" size={34} />
        </span>
        <h1>Algo falló</h1>
        <p>
          La aplicación encontró datos que no pudo leer. Puedes intentar volver
          al inicio o, si el problema continúa, exportar un respaldo y
          restablecer los datos locales.
        </p>

        {this.state.message && (
          <p className="inline-message warning" role="status">
            {this.state.message}
          </p>
        )}

        <div className="error-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={this.handleGoHome}
          >
            Volver a Inicio
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => void this.handleExport()}
            disabled={this.state.busy}
          >
            Exportar respaldo
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => void this.handleReset()}
            disabled={this.state.busy}
          >
            {this.state.busy ? 'Restableciendo…' : 'Restablecer datos'}
          </button>
        </div>
      </main>
    );
  }
}
