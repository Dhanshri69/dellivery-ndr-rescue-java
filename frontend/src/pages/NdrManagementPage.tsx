import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import { api } from '../services/api';
import { formatInr, formatTimeAgo, REASON_LABELS, type NdrCaseItem } from '../types';
import { DemoBadge, LanguageBadge, ReasonLabel, StatusBadge, TmsBadge } from '../components/StatusBadge';
import { CaseDetailDrawer } from '../components/CaseDetailDrawer';
import { PilotImportModal } from '../components/PilotImportModal';

export function NdrManagementPage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState<NdrCaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('all');
  const [status, setStatus] = useState('all');
  const [language, setLanguage] = useState('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getNdrCases({ search, reason, status, language });
      setCases(res.cases);
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to fetch NDR cases.' });
    } finally {
      setLoading(false);
    }
  }, [search, reason, status, language]);

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const handleTriggerAi = async (orderId: string) => {
    setBusyId(orderId);
    try {
      const res = await api.triggerAgent(orderId);
      showToast('ok', `AI triggered for ${orderId} (${res.language.toUpperCase()} via ${res.provider}). Message sent to chat.`);
      await load();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'AI trigger failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulateWebhook = async () => {
    setBusyId('simulate');
    try {
      const res = await api.simulateDemoNdr(undefined, false);
      showToast('ok', `Simulated TMS webhook ingested for ${res.event.orderId} (${res.event.reason}).`);
      await load();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Webhook simulation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await api.updateNdrStatus(orderId, 'recovered', 'Manually resolved in Operations Console');
      showToast('ok', `Order ${orderId} marked recovered & synced to TMS.`);
      await load();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEscalate = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await api.escalateNdr(orderId, 'Operator escalated from NDR Management table');
      showToast('ok', `Order ${orderId} escalated to human operator queue.`);
      await load();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Escalation failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Operations Console</h2>
          <p className="text-xs text-slate-400">
            Showing <strong className="text-white">{cases.length}</strong> failed delivery cases synced from the simulated TMS.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setImportOpen(true)} className="btn-secondary text-xs py-2">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
            Import Pilot CSV/JSON
          </button>
          <button onClick={handleSimulateWebhook} disabled={busyId === 'simulate'} className="btn-primary text-xs py-2">
            <Webhook className="h-3.5 w-3.5" />
            {busyId === 'simulate' ? 'Sending...' : 'Simulate TMS Webhook'}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast.text}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="glass-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, customer name, phone, brand, AWB..."
            className="input-field pl-9 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-3">
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="input-field py-2 text-xs">
            <option value="all">All Failure Reasons</option>
            {Object.entries(REASON_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="pending">Pending NDR</option>
            <option value="awaiting_customer">Awaiting Reply</option>
            <option value="awaiting_confirmation">Confirm Cancel</option>
            <option value="recovered">Recovered</option>
            <option value="escalated">Escalated</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="input-field py-2 text-xs">
            <option value="all">All Languages</option>
            <option value="en">English (EN)</option>
            <option value="hi">Hindi (HI)</option>
            <option value="mr">Marathi (MR)</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800/80 bg-navy-950/60 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-3">Order</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Reason</th>
                <th className="px-3 py-3">AI Status</th>
                <th className="px-3 py-3">Reply / Action</th>
                <th className="px-3 py-3">TMS</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-3 py-4">
                      <div className="h-5 rounded bg-slate-800/50 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    No NDR cases match your filters. Try clearing filters or simulate a TMS webhook.
                  </td>
                </tr>
              ) : (
                cases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedOrderId(c.order_id)}
                        className="font-mono font-semibold text-cyan-300 hover:underline flex items-center gap-1.5"
                      >
                        {c.order_id}
                      </button>
                      <div className="mt-1 flex items-center gap-1.5">
                        <DemoBadge isDemo={c.is_demo} />
                        <span className="text-[10px] text-slate-400">{formatInr(c.cod_amount)}</span>
                        <span className="text-[10px] text-slate-500">· {formatTimeAgo(c.updated_at)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-100">{c.customer_name}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">{c.customer_phone}</span>
                        <LanguageBadge language={c.detected_language} />
                      </div>
                    </td>
                    <td className="px-3 py-3 max-w-[155px]">
                      <ReasonLabel reason={c.reason} />
                      <p className="mt-0.5 text-[10px] text-slate-500 truncate">{c.brand_name}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-3 py-3 max-w-[190px]">
                      <p className="truncate text-slate-300 text-[11px]">{c.customer_last_reply || '—'}</p>
                      <p className="text-[10px] font-mono text-violet-300 truncate">
                        {c.recovery_action || (c.last_intent ? `intent: ${c.last_intent}` : 'awaiting outreach')}
                      </p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <TmsBadge status={c.tms_status} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setSelectedOrderId(c.order_id)}
                          className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-1.5 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                          title="Inspect case"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => navigate(`/chat?orderId=${encodeURIComponent(c.order_id)}`)}
                          className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-1.5 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                          title="Open Customer Chat"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleTriggerAi(c.order_id)}
                          disabled={busyId === c.order_id}
                          className="rounded-lg border border-violet-500/35 bg-violet-500/15 p-1.5 text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                          title="Trigger / Retry AI Recovery"
                        >
                          {c.status === 'pending' ? <Bot className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                        </button>
                        {c.status !== 'recovered' && (
                          <button
                            onClick={() => handleResolve(c.order_id)}
                            disabled={busyId === c.order_id}
                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-300 hover:bg-emerald-500/20"
                            title="Manually mark recovered"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {c.status !== 'escalated' && (
                          <button
                            onClick={() => handleEscalate(c.order_id)}
                            disabled={busyId === c.order_id}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                            title="Escalate to human"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CaseDetailDrawer
        orderId={selectedOrderId}
        onClose={() => setSelectedOrderId(null)}
        onMutated={load}
      />

      <PilotImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={load}
      />
    </div>
  );
}
