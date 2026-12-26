import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../hooks/useToast';

export function ToastContainer({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2.5 backdrop-blur-xl shadow-2xl ${
              t.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
                : t.type === 'err'
                  ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                  : 'border-cyan-500/40 bg-navy-900/95 text-cyan-100'
            }`}
          >
            {t.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : t.type === 'err' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-cyan-400" />
            )}
            <span className="flex-1">{t.text}</span>
            <button onClick={() => onDismiss(t.id)} className="text-slate-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
