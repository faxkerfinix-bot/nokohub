import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  variant: ToastVariant;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ToastContextValue {
  showToast: (title: string, variant?: ToastVariant) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const showToast = useCallback((title: string, variant: ToastVariant = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, title, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmChoice = (val: boolean) => {
    if (confirmState) {
      confirmState.resolve(val);
      setConfirmState(null);
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, confirm }}>
      {children}

      {/* Toast Stack */}
      <div className="fixed top-4 right-4 z-[2000] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
        {toasts.map((t) => {
          const style =
            t.variant === 'success'
              ? 'bg-[#B8E8BD] text-[#183B1D] border-[#252525]/20'
              : t.variant === 'error'
              ? 'bg-[#FF9EBA] text-[#4D1426] border-[#252525]/20'
              : 'bg-white text-[#252525] border-[#252525]/20';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-[14px] border shadow-[0_3px_0_rgba(37,37,37,0.12)] text-sm font-medium transition-all ${style}`}
            >
              {t.variant === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {t.variant === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />}
              {t.variant === 'info' && <Info className="w-4 h-4 shrink-0" />}
              <span className="flex-1 leading-snug">{t.title}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="p-1 rounded-lg hover:bg-black/5"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-[2100] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="noko-card max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-lg font-bold text-[#252525]">{confirmState.options.title}</h3>
            <p className="mt-2 text-sm text-[#77736B] leading-relaxed">{confirmState.options.message}</p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="noko-btn px-4 py-2.5 text-sm font-semibold border border-[#252525]/15 bg-[#F7F5EF] text-[#252525] hover:bg-[#ECE8DC] min-h-[44px]"
              >
                {confirmState.options.cancelLabel || 'Batal'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`noko-btn px-5 py-2.5 text-sm font-bold border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.14)] min-h-[44px] ${
                  confirmState.options.destructive
                    ? 'bg-[#FF9EBA] text-[#4D1426] hover:bg-[#ff8aad]'
                    : 'bg-[#F6D84A] text-[#252525] hover:bg-[#f2cf2e]'
                }`}
              >
                {confirmState.options.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
