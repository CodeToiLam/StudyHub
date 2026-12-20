import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  appLabel: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Lỗi không xác định' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[StudyHub:${this.props.appLabel}]`, error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm dark:border-rose-900/60 dark:bg-slate-900">
            <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertTriangle className="size-6" aria-hidden="true" />
            </span>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Ứng dụng “{this.props.appLabel}” gặp sự cố
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Các ứng dụng khác trong StudyHub vẫn hoạt động bình thường. ({this.state.message})
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Thử tải lại
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
