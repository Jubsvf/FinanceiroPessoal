import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado ao exibir esta tela.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FinPlan UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F3EDE2] dark:bg-[#0F140E] text-[#1F211B] dark:text-[#EAF0E7]">
          <div className="max-w-md w-full rounded-2xl bg-[#FAF6EE] dark:bg-[#171E16] border border-[#DFD6C5] dark:border-[#2A3528] p-6 space-y-4 shadow-sm">
            <h1 className="text-base font-semibold">
              Algo deu errado ao exibir esta tela
            </h1>
            <p className="text-xs text-[#625F53] dark:text-[#9BA896] break-words">
              {this.state.message}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-lg cursor-pointer"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-9 px-4 text-xs font-medium text-[#1F211B] dark:text-[#EAF0E7] bg-[#EFE9DC] dark:bg-[#111710] border border-[#DFD6C5] dark:border-[#2F3B2D] rounded-lg cursor-pointer"
              >
                Recarregar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
