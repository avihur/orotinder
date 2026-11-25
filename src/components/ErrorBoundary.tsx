import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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
      message: error?.message || 'אירעה שגיאה לא צפויה.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Chavrutinder ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const isQuota = this.state.message.toLowerCase().includes('quota');
      return (
        <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E7E5E0] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-[#BE123C] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1C1917]">
              משהו השתבש בבית המדרש
            </h2>
            <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
              {isQuota
                ? 'מכסת הקריאות היומית של מסד הנתונים הגיעה לגבול. היא תתאפס אוטומטית מחר.'
                : 'נתקלנו בתקלה זמנית בטעינת הנתונים. נסה לרענן את העמוד.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172554] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              רענן אפליקציה
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
