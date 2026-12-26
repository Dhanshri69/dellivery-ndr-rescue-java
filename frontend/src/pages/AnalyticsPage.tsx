import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { IndianRupee, Percent, ShieldCheck, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import { formatInr, LANGUAGE_LABELS, REASON_LABELS, type AnalyticsResponse, type Language, type NdrReason } from '../types';
import { KpiCard } from '../components/KpiCard';

const LANG_COLORS: Record<string, string> = {
  en: '#22d3ee',
  hi: '#3b82f6',
  mr: '#7c5cff',
};

export function AnalyticsPage() {
  const [rtoCost, setRtoCost] = useState(175);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getAnalytics(rtoCost)
      .then(setData)
      .finally(() => setLoading(false));
  }, [rtoCost]);

  const reasonData = (data?.byReason || []).map((r) => ({
    name: REASON_LABELS[r.reason as NdrReason] || r.reason,
    total: Number(r.total),
    recovered: Number(r.recovered),
    pending: Number(r.pending),
  }));

  const langData = (data?.byLanguage || []).map((l) => ({
    code: l.language,
    name: LANGUAGE_LABELS[l.language as Language] || l.language.toUpperCase(),
    value: Number(l.total),
    recovered: Number(l.recovered),
  }));

  return (
    <div className="space-y-6">
      {/* Header + RTO Cost Simulator */}
      <div className="glass-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Recovery & Revenue Analytics</h2>
          <p className="text-xs text-slate-400">
            All metrics are computed live from MySQL database records. Adjust RTO unit cost (₹150–₹200) to model business impact.
          </p>
        </div>
        <div className="rounded-xl border border-slate-700/80 bg-navy-950/75 px-4 py-3 min-w-[260px]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400">RTO Cost Assumption</span>
            <span className="font-mono font-bold text-emerald-300">₹{rtoCost} / RTO</span>
          </div>
          <input
            type="range"
            min={150}
            max={200}
            step={5}
            value={rtoCost}
            onChange={(e) => setRtoCost(Number(e.target.value))}
            className="w-full accent-electric-cyan cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
            <span>₹150</span>
            <span>₹175</span>
            <span>₹200</span>
          </div>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Recovery Rate"
            value={`${data.kpis.recoveryRate}%`}
            subtitle={data.kpis.formula.recoveryRate}
            icon={Percent}
            accent="cyan"
          />
          <KpiCard
            label="RTO Prevented"
            value={data.kpis.rtoPrevented}
            subtitle={`Out of ${data.kpis.failedDeliveries} NDR cases`}
            icon={ShieldCheck}
            accent="emerald"
          />
          <KpiCard
            label="Revenue Saved"
            value={formatInr(data.kpis.moneySavedInr)}
            subtitle={data.kpis.formula.moneySaved}
            icon={IndianRupee}
            accent="violet"
          />
          <KpiCard
            label="Potential Total Savings"
            value={formatInr(data.kpis.potentialSavingsInr)}
            subtitle="Recovered + pending NDR orders"
            icon={TrendingUp}
            accent="blue"
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="glass-card rounded-2xl p-5 xl:col-span-8">
          <h3 className="font-display text-base font-bold text-white mb-1">Daily NDR Volume & Savings (INR)</h3>
          <p className="text-xs text-slate-400 mb-4">Bars show daily NDR & recovered counts; line shows INR saved</p>
          <div className="h-72">
            {loading && !data ? (
              <div className="h-full rounded-xl bg-slate-800/40 animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data?.dailyTrends || []} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis yAxisId="left" tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#34d399', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#081023',
                      borderColor: 'rgba(124,92,255,0.4)',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar yAxisId="left" dataKey="total" name="Total NDR" fill="#7c5cff" radius={[6, 6, 0, 0]} />
                  <Bar yAxisId="left" dataKey="recovered" name="Recovered" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="savingsInr" name="Savings (₹)" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 xl:col-span-4">
          <h3 className="font-display text-base font-bold text-white mb-1">Language Distribution</h3>
          <p className="text-xs text-slate-400 mb-4">Customer conversations across EN / HI / MR</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={langData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={4}
                >
                  {langData.map((entry, idx) => (
                    <Cell key={idx} fill={LANG_COLORS[entry.code] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#081023',
                    borderColor: 'rgba(34,211,238,0.4)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2">
            {langData.map((l) => (
              <div key={l.code} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: LANG_COLORS[l.code] || '#64748b' }} />
                  {l.name}
                </span>
                <span className="font-mono text-slate-200">
                  {l.value} cases ({l.recovered} saved)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reason Breakdown + Brand Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="glass-card rounded-2xl p-5 xl:col-span-6">
          <h3 className="font-display text-base font-bold text-white mb-4">Recovered vs Total by NDR Reason</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reasonData} margin={{ top: 0, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" tick={{ fill: '#cbd5e1', fontSize: 10 }} tickFormatter={(v) => String(v).split(' ')[0]} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#081023',
                    borderColor: 'rgba(124,92,255,0.4)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="total" name="Total Failed" fill="#7c5cff" radius={[6, 6, 0, 0]} />
                <Bar dataKey="recovered" name="Recovered" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 xl:col-span-6">
          <h3 className="font-display text-base font-bold text-white mb-4">D2C Brand Recovery Breakdown</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2.5">Brand</th>
                  <th className="py-2.5 text-right">NDR Cases</th>
                  <th className="py-2.5 text-right">Recovered</th>
                  <th className="py-2.5 text-right">Savings (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(data?.byBrand || []).map((b) => (
                  <tr key={b.brand} className="hover:bg-slate-800/25">
                    <td className="py-3 font-medium text-slate-100">{b.brand}</td>
                    <td className="py-3 text-right font-mono text-slate-300">{b.total}</td>
                    <td className="py-3 text-right font-mono text-emerald-300">{b.recovered}</td>
                    <td className="py-3 text-right font-mono font-semibold text-cyan-300">
                      {formatInr(Number(b.revenue_saved))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
