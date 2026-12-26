import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'blue';
  index?: number;
}

const ACCENTS = {
  violet: 'from-violet-500/25 to-violet-500/5 text-violet-300 border-violet-500/25',
  cyan: 'from-cyan-500/25 to-cyan-500/5 text-cyan-300 border-cyan-500/25',
  emerald: 'from-emerald-500/25 to-emerald-500/5 text-emerald-300 border-emerald-500/25',
  amber: 'from-amber-500/25 to-amber-500/5 text-amber-300 border-amber-500/25',
  rose: 'from-rose-500/25 to-rose-500/5 text-rose-300 border-rose-500/25',
  blue: 'from-blue-500/25 to-blue-500/5 text-blue-300 border-blue-500/25',
};

export function KpiCard({ label, value, subtitle, icon: Icon, accent = 'violet', index = 0 }: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
      className="glass-card-hover rounded-2xl p-4 sm:p-5 relative overflow-hidden"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 truncate">{label}</p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">{value}</p>
          {subtitle && <p className="mt-1.5 text-xs text-slate-400 leading-snug">{subtitle}</p>}
        </div>
        <div className={`shrink-0 rounded-xl border bg-gradient-to-br p-2.5 ${ACCENTS[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}
