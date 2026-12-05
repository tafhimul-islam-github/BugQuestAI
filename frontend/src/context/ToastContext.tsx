import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

interface ToastContextValue {
  toast: ToastApi;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconWrap: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    container: 'bg-white/95 border-emerald-200 text-slate-900 shadow-lg shadow-emerald-950/5',
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-white/95 border-rose-200 text-slate-900 shadow-lg shadow-rose-950/5',
    iconWrap: 'bg-rose-50 text-rose-600 border-rose-200',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-white/95 border-amber-200 text-slate-900 shadow-lg shadow-amber-950/5',
    iconWrap: 'bg-amber-50 text-amber-600 border-amber-200',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-white/95 border-blue-200 text-slate-900 shadow-lg shadow-blue-950/5',
    iconWrap: 'bg-blue-50 text-blue-600 border-blue-200',
    Icon: Info,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Record<number, number>>({});

  const dismiss = useCallback((id: number) => {
    if (timers.current[id]) {
      window.clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (variant: ToastVariant, message: string) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-4), { id, variant, message }]);
      timers.current[id] = window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  const toast = useMemo<ToastApi>(
    () => ({
      success: (message: string) => push('success', message),
      error: (message: string) => push('error', message),
      warning: (message: string) => push('warning', message),
      info: (message: string) => push('info', message),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-20 right-4 z-[100] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const style = VARIANT_STYLES[item.variant];
            const Icon = style.Icon;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, x: 24, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                role="status"
                className={`pointer-events-auto flex items-start gap-3 px-3.5 py-3 rounded-2xl border backdrop-blur-md ${style.container}`}
              >
                <div
                  className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <p className="flex-1 text-xs font-semibold leading-relaxed text-slate-800 pt-1">
                  {item.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
