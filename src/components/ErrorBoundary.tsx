import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { loadLanguage } from '../utils/i18n';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const isId = loadLanguage() === 'id';
    return {
      hasError: true,
      message:
        error?.message ||
        (isId
          ? 'Terjadi kesalahan tak terduga saat memproses file.'
          : 'An unexpected error occurred while processing files.'),
    };
  }

  componentDidCatch(error: Error) {
    // Keep silent in UI except safe state display
    void error;
  }

  render() {
    if (this.state.hasError) {
      const isId = loadLanguage() === 'id';
      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
          <div className="max-w-md w-full bg-surface border border-hairline rounded-2xl shadow-lg p-6 space-y-4 text-center animate-modal-panel">
            <div className="mx-auto w-11 h-11 rounded-full bg-danger-soft text-danger flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">
              {isId ? 'Terjadi kesalahan' : 'Something went wrong'}
            </h1>
            <p className="text-xs text-ink-secondary break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isId ? 'Coba Lagi' : 'Try Again'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
