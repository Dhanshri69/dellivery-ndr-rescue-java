import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  IndianRupee,
  PackageCheck,
  PackageX,
  Percent,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { formatInr, formatTimeAgo, REASON_LABELS, type AnalyticsResponse, type NdrReason } from '../types';
import { Hero3D } from '../components/Hero3D';
import { KpiCard } from '../components/KpiCard';

const REASON_COLORS = ['#7c5cff', '#22d3ee', '#3b82f6', '#f59e0b', '#f43f5e'];

export function OverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoBanner, setDemoBanner] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await api.getAnalytics();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const launchOneClickDemo = async () => {
    setDemoBusy(true);
    setDemoBanner('');
    try {
      const res = await api.simulateDemoNdr('mr', true);
      setDemoBanner(`Created live NDR order ${res.event.orderId} & dispatched Marathi AI outreach!`);
      await load();
      navigate(`/chat?orderId=${encodeURIComponent(res.event.orderId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo launch failed.');
    } finally {
      setDemoBusy(false);
    }
  };

  const kpis = data?.kpis;
  const shortReasonLabels: Record<string, string> = {
    customer_unavailable: 'Unavailable',
    wrong_address: 'Wrong Address',
    did_not_place_order: 'Not Ordered',
    refused_delivery: 'Refused',
    customer_unreachable: 'Unreachable',
  };

  const reasonData = (data?.byReason || []).map((r) => ({
    name: shortReasonLabels[r.reason] || REASON_LABELS[r.reason as NdrReason] || r.reason,
    total: Number(r.total),
    recovered: Number(r.recovered),
  }));

  return (
    <div className="space-y-6">
      {/* 3D Hero Section */}
      <section className="glass-card rounded-3xl p-6 sm:p-8 relative overflow-hidden grid-overlay">
        <div className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-electric-violet/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-10 h-64 w-64 rounded-full bg-electric-cyan/15 blur-3xl" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-[11px] font-semibold text-violet-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Autonomous COD Recovery · English · हिन्दी · मराठी
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.12]">
              Turn Failed COD Deliveries into{' '}
              <span className="gradient-text">Recovered Revenue</span>
            </h2>

            <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
              Built for 2,000 D2C brands fighting 18% first-attempt COD failures. Our state-based AI agent reaches
              customers in their preferred language, executes validated recovery tools, and writes back to the TMS in real time.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button onClick={launchOneClickDemo} disabled={demoBusy} className="btn-primary px-5 py-3">
                <Play className="h-4 w-4 fill-current" />
                {demoBusy ? 'Launching Live Demo...' : 'One-Click Live Demo'}
              </button>
              <button onClick={() => navigate('/ndr')} className="btn-secondary px-5 py-3">
                Operations Console
                <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={() => navigate('/agent')} className="btn-secondary px-4 py-3">
                <Bot className="h-4 w-4 text-violet-300" />
                AI Console
              </button>
            </div>

            {demoBanner && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4" />
                {demoBanner}
              </div>
            )}

            {kpis && (
              <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
                <span>
                  <strong className="text-white">{formatInr(kpis.moneySavedInr)}</strong> saved ({kpis.formula.moneySaved})
                </span>
                <span>
                  Dataset: <strong className="text-cyan-300">{kpis.demoOrdersCount}</strong> labeled demo orders
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <Hero3D recoveryRate={kpis?.recoveryRate || 0} />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="glass-card h-28 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : kpis ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label="Total Orders"
              value={kpis.totalOrders}
              subtitle={`${formatInr(kpis.codValueAtRisk)} COD currently at risk`}
              icon={PackageCheck}
              accent="blue"
              index={0}
            />
            <KpiCard
              label="Failed Deliveries (NDR)"
              value={kpis.failedDeliveries}
              subtitle={`${kpis.escalated} escalated · ${kpis.cancelled} cancelled`}
              icon={PackageX}
              accent="amber"
              index={1}
            />
            <KpiCard
              label="Recovered Orders"
              value={kpis.recoveredOrders}
              subtitle={`${formatInr(kpis.codValueRecovered)} COD value rescued`}
              icon={CheckCircle2}
              accent="emerald"
              index={2}
            />
            <KpiCard
              label="Pending NDR Cases"
              value={kpis.pendingNdr}
              subtitle="Ready for AI or awaiting reply"
              icon={Clock}
              accent="violet"
              index={3}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard
              label="RTO Prevented"
              value={kpis.rtoPrevented}
              subtitle="1:1 with verified recovered deliveries"
              icon={ShieldCheck}
              accent="cyan"
              index={4}
            />
            <KpiCard
              label="Estimated Money Saved"
              value={formatInr(kpis.moneySavedInr)}
              subtitle={`${kpis.rtoPrevented} × ₹${kpis.rtoCostInr} RTO cost`}
              icon={IndianRupee}
              accent="emerald"
              index={5}
            />
            <KpiCard
              label="Recovery Success Rate"
              value={`${kpis.recoveryRate}%`}
              subtitle={kpis.formula.recoveryRate}
              icon={Percent}
              accent="violet"
              index={6}
            />
          </div>
        </>
      ) : null}

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="glass-card rounded-2xl p-5 xl:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cyan-400" />
                Daily Recovery & NDR Trend
              </h3>
              <p className="text-xs text-slate-400">Live aggregation from persisted database records</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailyTrends || []} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c5cff" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#7c5cff" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradRec" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#081023',
                    borderColor: 'rgba(124,92,255,0.4)',
                    borderRadius: 12,
                    fontSize: 12,
                    color: '#f1f5f9',
                  }}
                />
                <Area type="monotone" dataKey="total" name="NDR Cases" stroke="#7c5cff" strokeWidth={2} fill="url(#gradTotal)" />
                <Area type="monotone" dataKey="recovered" name="Recovered" stroke="#22d3ee" strokeWidth={2.5} fill="url(#gradRec)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 xl:col-span-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-bold text-white">Failed Deliveries by Reason</h3>
            <p className="text-xs text-slate-400">Real-time distribution across the 5 NDR categories</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reasonData} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={106}
                  tick={{ fill: '#cbd5e1', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#081023',
                    borderColor: 'rgba(34,211,238,0.4)',
                    borderRadius: 12,
                    fontSize: 12,
                    color: '#f1f5f9',
                  }}
                />
                <Bar dataKey="total" name="Total Cases" radius={[0, 8, 8, 0]}>
                  {reasonData.map((_, idx) => (
                    <Cell key={idx} fill={REASON_COLORS[idx % REASON_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity Feed + ROI Transparency */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="glass-card rounded-2xl p-5 xl:col-span-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-white">Recent Activity Feed</h3>
            <button onClick={() => navigate('/ndr')} className="text-xs font-medium text-cyan-300 hover:underline">
              View all cases →
            </button>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-72 overflow-y-auto pr-1">
            {(data?.recentActivity || []).slice(0, 10).map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-4 py-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-200">{log.action.replace(/_/g, ' ')}</span>
                    {log.order_id && (
                      <span className="rounded bg-violet-500/15 border border-violet-500/25 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
                        {log.order_id}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-slate-500">Actor: {log.actor}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">{formatTimeAgo(log.created_at)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 xl:col-span-4 space-y-4">
          <h3 className="font-display text-base font-bold text-white">Transparent ROI Calculation</h3>
          <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5 space-y-2.5 text-xs">
            <div>
              <p className="text-slate-400">Recovery Rate Formula</p>
              <p className="font-mono text-cyan-300 mt-1">{kpis?.formula.recoveryRate || 'Loading...'}</p>
            </div>
            <div className="border-t border-slate-800/80 pt-2.5">
              <p className="text-slate-400">Money Saved Formula (₹150–₹200 configurable)</p>
              <p className="font-mono text-emerald-300 mt-1">{kpis?.formula.moneySaved || 'Loading...'}</p>
            </div>
            <div className="border-t border-slate-800/80 pt-2.5">
              <p className="text-slate-400">Additional Recoverable Upside</p>
              <p className="font-display text-lg font-bold text-white mt-0.5">
                {formatInr((kpis?.pendingNdr || 0) * (kpis?.rtoCostInr || 175))}
              </p>
              <p className="text-[11px] text-slate-500">If all pending NDR cases are recovered</p>
            </div>
          </div>
          <button onClick={() => navigate('/analytics')} className="btn-secondary w-full text-xs">
            Explore Full Analytics & ROI Simulator
          </button>
        </div>
      </div>
    </div>
  );
}
