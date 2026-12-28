import React from 'react';
import { RefreshCw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'Unexpected error',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#04060d] px-6 text-center text-white">
          <h1 className="text-2xl font-bold">حدث خطأ غير متوقع</h1>
          <p className="max-w-md text-sm text-slate-400">
            تم إيقاف العملية بأمان. اضغط على إعادة المحاولة لاستئناف استخدام Omar Game Emulator.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-6 text-sm font-semibold text-white"
          >
            <RefreshCw className="h-4 w-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
