import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  RefreshCw,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import {
  formatInr,
  formatTimeAgo,
  type AgentAction,
  type AuditLogItem,
  type DeliveryAttempt,
  type NdrCaseItem,
} from '../types';
import { DemoBadge, LanguageBadge, ReasonLabel, StatusBadge, TmsBadge } from './StatusBadge';

interface Props {
  orderId: string | null;
  onClose: () => void;
  onMutated: () => void;
}

export function CaseDetailDrawer({ orderId, onClose, onMutated }: Props) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<{
    case: NdrCaseItem;
    deliveryAttempts: DeliveryAttempt[];
    agentActions: AgentAction[];
    auditLogs: AuditLogItem[];
  } | null>(null);
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async (id: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.getNdrCaseDetail(id);
      setDetail(res);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load case.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) load(orderId);
  }, [orderId]);

  const handleAction = async (label: string, fn: () => Promise<unknown>) => {
    if (!orderId) return;
    setBusy(label);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ type: 'ok', text: `${label} succeeded and persisted to database.` });
      await load(orderId);
      onMutated();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : `${label} failed.` });
    } finally {
      setBusy('');
    }
  };

  return (
    <AnimatePresence>
      {orderId && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-xl border-l border-slate-800 bg-navy-900/95 backdrop-blur-2xl flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-cyan-300">{orderId}</span>
                  {detail?.case && <DemoBadge isDemo={detail.case.is_demo} />}
                  {detail?.case && <StatusBadge status={detail.case.status} />}
                </div>
                <p className="mt-0.5 text-xs text-slate-400 truncate">
                  {detail?.case.customer_name || 'Loading case...'} · {detail?.case.brand_name}
                </p>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loading && !detail ? (
                <div className="space-y-3">
                  <div className="h-24 rounded-xl bg-slate-800/50 animate-pulse" />
                  <div className="h-32 rounded-xl bg-slate-800/50 animate-pulse" />
                  <div className="h-40 rounded-xl bg-slate-800/50 animate-pulse" />
                </div>
              ) : detail ? (
                <>
                  {feedback && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                        feedback.type === 'ok'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      {feedback.type === 'ok' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      {feedback.text}
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      onClick={() => handleAction('AI Recovery', () => api.triggerAgent(detail.case.order_id))}
                      disabled={Boolean(busy)}
                      className="btn-primary py-2 text-xs"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      {busy === 'AI Recovery' ? 'Running...' : 'Trigger AI'}
                    </button>
                    <button
                      onClick={() => navigate(`/chat?orderId=${encodeURIComponent(detail.case.order_id)}`)}
                      className="btn-secondary py-2 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-cyan-300" />
                      View Chat
                    </button>
                    <button
                      onClick={() => handleAction('Manual Resolve', () => api.updateNdrStatus(detail.case.order_id, 'recovered', 'Resolved by operator'))}
                      disabled={Boolean(busy)}
                      className="btn-secondary py-2 text-xs hover:border-emerald-500/40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Resolve
                    </button>
                    <button
                      onClick={() => handleAction('Escalate', () => api.escalateNdr(detail.case.order_id, 'Escalated from case inspector'))}
                      disabled={Boolean(busy)}
                      className="btn-secondary py-2 text-xs hover:border-rose-500/40"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                      Escalate
                    </button>
                  </div>

                  {/* Order & Customer Details */}
                  <div className="glass-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Package className="h-3.5 w-3.5 text-violet-400" />
                        Order & Customer
                      </h3>
                      <TmsBadge status={detail.case.tms_status} />
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500">Product</span>
                        <p className="font-medium text-slate-100 mt-0.5">{detail.case.product_name}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">COD Amount</span>
                        <p className="font-display text-sm font-bold text-cyan-300 mt-0.5">
                          {formatInr(detail.case.cod_amount)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">AWB Number</span>
                        <p className="font-mono text-slate-200 mt-0.5">{detail.case.awb_number}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Scheduled Date</span>
                        <p className="font-medium text-slate-200 mt-0.5">{detail.case.scheduled_date || 'Not scheduled'}</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-300 col-span-2">
                        <Phone className="h-3.5 w-3.5 text-slate-500" />
                        {detail.case.customer_phone} · <LanguageBadge language={detail.case.detected_language} />
                      </div>
                      <div className="flex items-start gap-1.5 text-slate-300 col-span-2">
                        <MapPin className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>
                          {detail.case.shipping_address}, {detail.case.city} - {detail.case.pincode}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-300">Failure Reason</span>
                        <ReasonLabel reason={detail.case.reason} />
                      </div>
                      <p className="text-slate-400">{detail.case.raw_reason}</p>
                      {detail.case.recommendation && (
                        <p className="pt-1 text-cyan-300/90">AI Recommendation: {detail.case.recommendation}</p>
                      )}
                    </div>
                  </div>

                  {/* Delivery Attempts */}
                  <div className="glass-card rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 text-cyan-400" />
                      Delivery Attempts ({detail.deliveryAttempts.length})
                    </h3>
                    {detail.deliveryAttempts.map((att) => (
                      <div key={att.id} className="rounded-xl border border-slate-800/70 bg-navy-950/50 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-200">
                            Attempt #{att.attempt_number} · {att.hub_name}
                          </span>
                          <span className="text-[10px] text-slate-500">{formatTimeAgo(att.attempted_at)}</span>
                        </div>
                        <p className="mt-1 text-slate-400">
                          Rider: {att.rider_name} · Outcome: <span className="text-amber-300">{att.outcome}</span>
                        </p>
                        {att.notes && <p className="mt-0.5 text-slate-500">{att.notes}</p>}
                      </div>
                    ))}
                  </div>

                  {/* Tool Execution Logs */}
                  <div className="glass-card rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5 text-violet-400" />
                      AI Tool Execution Logs ({detail.agentActions.length})
                    </h3>
                    {detail.agentActions.length === 0 ? (
                      <p className="text-xs text-slate-500">No tool calls recorded yet. Click Trigger AI to start.</p>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {detail.agentActions.map((act) => (
                          <div key={act.id} className="rounded-xl border border-slate-800/70 bg-navy-950/60 p-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-violet-300">{act.tool_name}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  act.status === 'success'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {act.status} · {act.duration_ms}ms
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400 truncate">
                              {(() => {
                                try {
                                  return JSON.parse(act.output_json).message || act.output_json;
                                } catch {
                                  return act.output_json;
                                }
                              })()}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Audit Trail */}
                  <div className="glass-card rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-blue-400" />
                      Audit Trail ({detail.auditLogs.length})
                    </h3>
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {detail.auditLogs.map((log) => (
                        <div key={log.id} className="flex items-start justify-between gap-3 border-l-2 border-violet-500/40 pl-3 py-1 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-200">{log.action}</p>
                            <p className="text-[11px] text-slate-500">Actor: {log.actor}</p>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-500">{formatTimeAgo(log.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
