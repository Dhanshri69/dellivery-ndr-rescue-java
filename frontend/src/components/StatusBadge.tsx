import { LANGUAGE_LABELS, REASON_LABELS, type Language, type NdrReason, type NdrStatus } from '../types';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ai_active: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  awaiting_customer: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  awaiting_confirmation: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35',
  recovered: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  cancelled: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  escalated: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  rto_initiated: 'bg-red-500/20 text-red-300 border-red-500/40',
};

const STATUS_TEXT: Record<NdrStatus, string> = {
  pending: 'Pending NDR',
  ai_active: 'AI Active',
  awaiting_customer: 'Awaiting Reply',
  awaiting_confirmation: 'Confirm Cancel',
  recovered: 'Recovered',
  cancelled: 'Cancelled',
  escalated: 'Escalated',
  rto_initiated: 'RTO Initiated',
};

export function StatusBadge({ status }: { status: NdrStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap ${
        STATUS_STYLES[status] || STATUS_STYLES.pending
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-90" />
      {STATUS_TEXT[status] || status}
    </span>
  );
}

export function TmsBadge({ status }: { status: string }) {
  const color =
    status === 'DELIVERED' || status === 'RESCHEDULED' || status === 'ADDRESS_UPDATED' || status === 'OUT_FOR_DELIVERY'
      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
      : status === 'HOLD_FOR_OPERATOR'
        ? 'text-rose-300 bg-rose-500/10 border-rose-500/30'
        : status === 'CANCELLED' || status === 'RTO_INITIATED'
          ? 'text-slate-300 bg-slate-500/15 border-slate-500/30'
          : 'text-sky-300 bg-sky-500/10 border-sky-500/30';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap ${color}`}>
      {status}
    </span>
  );
}

export function LanguageBadge({ language }: { language: Language }) {
  const style =
    language === 'mr'
      ? 'bg-violet-500/15 text-violet-200 border-violet-500/30'
      : language === 'hi'
        ? 'bg-blue-500/15 text-blue-200 border-blue-500/30'
        : 'bg-cyan-500/15 text-cyan-200 border-cyan-500/30';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style}`}>
      {language.toUpperCase()} · {LANGUAGE_LABELS[language].split(' ')[0]}
    </span>
  );
}

export function ReasonLabel({ reason }: { reason: NdrReason }) {
  return <span className="text-xs text-slate-300">{REASON_LABELS[reason] || reason}</span>;
}

export function DemoBadge({ isDemo }: { isDemo: number }) {
  if (!isDemo) {
    return (
      <span className="inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
        Pilot
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-slate-600/60 bg-slate-800/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
      Demo
    </span>
  );
}
