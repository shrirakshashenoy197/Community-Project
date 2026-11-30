import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

export const ConfirmDialog: React.FC = () => {
  const { confirmRequest, closeConfirm } = useLibrary();

  if (!confirmRequest) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E6E1D6] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                confirmRequest.destructive
                  ? 'bg-[#FEF2F2] text-[#B91C1C]'
                  : 'bg-[#EEF6F6] text-[#0D7377]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2
              id="confirm-dialog-title"
              className="text-base font-semibold text-[#0F2342]"
            >
              {confirmRequest.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {confirmRequest.message}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              confirmRequest.onConfirm();
              closeConfirm();
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 ${
              confirmRequest.destructive
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#0D7377] hover:bg-[#0A5C60]'
            }`}
          >
            {confirmRequest.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
