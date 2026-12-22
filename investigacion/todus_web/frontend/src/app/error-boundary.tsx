import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logger } from '@/lib/logger';
import { es } from '@/locales/es';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Captura errores de render y evita la pantalla en blanco. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error('Error de render', { message: error.message, componentStack: info.componentStack });
  }

  private reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[17px] font-semibold">{es.errors.renderTitle}</p>
        <p className="text-[13px] text-[var(--muted)]">{es.errors.renderBody}</p>
        <div className="flex gap-2">
          <Button onClick={this.reset}>{es.app.retry}</Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {es.app.reload}
          </Button>
        </div>
      </main>
    );
  }
}
