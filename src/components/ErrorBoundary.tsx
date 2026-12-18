import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuota: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuota: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const rawMsg = error?.message || 'An unexpected error occurred.';
    const isQuota =
      rawMsg.includes('Quota exceeded') ||
      rawMsg.includes('Free daily') ||
      rawMsg.includes('resource-exhausted');
    return {
      hasError: true,
      message: rawMsg,
      isQuota,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] p-6 text-[#102036]">
          <div className="w-full max-w-lg rounded-xl border border-[#E6E1D6] bg-white p-6 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B91C1C]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-serif text-lg font-bold text-[#0F2342]">
                  {this.state.isQuota
                    ? 'Daily Cloud Database Quota Reached'
                    : 'Something Went Wrong'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {this.state.isQuota
                    ? 'The free daily Firestore read/write limit has been reached. Quota resets daily at midnight Pacific time, or you can upgrade the project plan in Firebase Console.'
                    : 'Your existing library records remain safely stored. Reload the page to continue.'}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3 font-mono text-xs text-slate-700 break-words">
              {this.state.message.slice(0, 400)}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              {this.state.isQuota && (
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-[#0D7377] bg-[#EEF6F6] px-4 py-2 text-xs font-semibold text-[#0D7377] hover:bg-[#DFF0F0]"
                >
                  Open Firebase Database Quota
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '', isQuota: false });
                  window.location.reload();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19355F]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload Library
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
