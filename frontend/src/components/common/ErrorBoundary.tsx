import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in React component tree:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-6 bg-main">
          <div className="max-w-md w-full bg-surface rounded-3xl p-8 border border-border-theme shadow-xl text-center space-y-4">
            <div className="w-14 h-14 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center mx-auto border border-amber-500/20">
              <AlertTriangle className="h-7 w-7" />
            </div>
            
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-primary-text">Something went wrong</h2>
              <p className="text-xs text-secondary-text leading-relaxed">
                An unexpected UI rendering error occurred. The application recovered safely without crashing.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-subtle rounded-xl border border-border-theme text-left overflow-auto max-h-24">
                <p className="font-mono text-[11px] text-primary-text break-words">
                  {this.state.error.message || String(this.state.error)}
                </p>
              </div>
            )}

            <div className="flex items-center justify-center space-x-3 pt-2">
              <button
                onClick={this.handleReset}
                className="px-4 py-2 bg-accent hover:opacity-90 text-white text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition shadow-sm cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Again</span>
              </button>
              <button
                onClick={this.handleReload}
                className="px-4 py-2 bg-subtle hover:bg-border-theme text-primary-text text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition border border-border-theme cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Reload Page</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
