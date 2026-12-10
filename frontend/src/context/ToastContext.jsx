import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

const ToastContext = createContext({
  toast: () => {},
});

let toastSeq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = 'info', duration = 3600 }) => {
      const id = ++toastSeq;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  const variantMeta = {
    success: {
      icon: CheckCircle2,
      border: 'border-emerald-500/30',
      accent: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    warning: {
      icon: AlertTriangle,
      border: 'border-amber-500/30',
      accent: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
    error: {
      icon: XCircle,
      border: 'border-rose-500/30',
      accent: 'text-rose-400',
      bg: 'bg-rose-500/10',
    },
    info: {
      icon: Info,
      border: 'border-cyan-500/30',
      accent: 'text-cyan-400',
      bg: 'bg-cyan-500/10',
    },
  };

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => {
            const meta = variantMeta[item.variant] || variantMeta.info;
            const Icon = meta.icon;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`pointer-events-auto glass-elevated rounded-2xl p-3.5 border ${meta.border} flex items-start gap-3`}
              >
                <div className={`w-8 h-8 rounded-xl ${meta.bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-4 h-4 ${meta.accent}`} />
                </div>
                <div className="flex-1 min-w-0">
                  {item.title && (
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </p>
                  )}
                  {item.description && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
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
}

export function useToast() {
  return useContext(ToastContext);
}
