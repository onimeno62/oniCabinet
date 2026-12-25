import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'خطای پیش‌بینی‌نشده در رابط کاربری رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('oniCabinet UI error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        dir="rtl"
        className="flex h-screen w-screen flex-col items-center justify-center p-6 text-center"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <div
          className="flex max-w-md flex-col items-center gap-4 rounded-[8px] border p-6 shadow-md"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        >
          <div
            className="flex h-12 w-12 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
          >
            <AlertTriangle size={24} />
          </div>
          <div>
            <h1 className="text-base font-bold">خطایی در نمایش برنامه رخ داد</h1>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              اطلاعات پروژه شما در حافظه مرورگر محفوظ است. با بارگذاری مجدد می‌توانید کار را ادامه دهید.
            </p>
            {this.state.message && (
              <p
                className="font-mono-tech mt-3 rounded-[4px] border px-2.5 py-1.5 text-[11px]"
                dir="ltr"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {this.state.message}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={this.handleReload}
            className="flex items-center gap-1.5 rounded-[5px] px-4 py-2 text-xs font-semibold transition-colors"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <RotateCcw size={14} />
            <span>بارگذاری مجدد برنامه</span>
          </button>
        </div>
      </div>
    );
  }
}
