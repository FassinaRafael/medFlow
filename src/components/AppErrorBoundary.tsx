import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { logAppEvent } from "../lib/appLogger";

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void logAppEvent({
      level: "error",
      event: "react_error_boundary",
      message: error.message || "Unexpected render error",
      metadata: {
        errorName: error.name,
        hasComponentStack: Boolean(info.componentStack),
      },
    });
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-page-margin">
        <div className="w-full max-w-[28rem] bg-surface-card border border-outline rounded-lg p-xl flex flex-col gap-md shadow-[0_8px_24px_rgba(15,23,42,0.12)]">
          <div className="flex items-center gap-sm text-error">
            <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h1 className="font-title text-title-md text-on-surface">
              Algo inesperado aconteceu
            </h1>
          </div>
          <p className="font-body text-body-md text-on-surface-secondary">
            Seus dados locais continuam salvos. Recarregue o aplicativo para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="self-start inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
          >
            <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Recarregar aplicativo</span>
          </button>
        </div>
      </div>
    );
  }
}
