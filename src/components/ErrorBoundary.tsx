import React from 'react';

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
    let message = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        message = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? 'op'} at ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-zinc-950 text-zinc-100"
          role="alert"
        >
          <div className="w-full max-w-md border border-red-500/60 bg-zinc-900 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-black tracking-wide text-red-400">
              SYSTEM FAULT
            </h2>
            <p className="text-sm text-zinc-300 mt-2 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm cursor-pointer"
            >
              Reload Los Solis VI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
