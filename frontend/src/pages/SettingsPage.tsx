import { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Building2,
  CheckCircle2,
  Cpu,
  Globe,
  Lock,
  RotateCcw,
  Save,
  Webhook,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { AiStatus, IntegrationItem } from '../types';

export function SettingsPage() {
  const { user, setLoginModalOpen } = useAuth();
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [rtoCost, setRtoCost] = useState(175);
  const [companyName, setCompanyName] = useState('Dellivery Logistics');
  const [supportEmail, setSupportEmail] = useState('ops@dellivery.ai');
  const [defaultLang, setDefaultLang] = useState('en');
  const [tone, setTone] = useState('empathetic_concise');
  const [requireCancelConfirm, setRequireCancelConfirm] = useState(true);
  const [autoTriggerWebhook, setAutoTriggerWebhook] = useState(true);
  const [notifEscalations, setNotifEscalations] = useState(true);
  const [notifDigest, setNotifDigest] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const res = await api.getSettings();
    setAiStatus(res.aiStatus);
    setIntegrations(res.integrations);
    const s = res.settings;
    if (s.roi) setRtoCost(Number(s.roi.rtoCostInr || 175));
    if (s.business) {
      setCompanyName(String(s.business.companyName || 'Dellivery Logistics'));
      setSupportEmail(String(s.business.supportEmail || 'ops@dellivery.ai'));
    }
    if (s.languages) setDefaultLang(String(s.languages.defaultLanguage || 'en'));
    if (s.ai) {
      setTone(String(s.ai.tone || 'empathetic_concise'));
      setRequireCancelConfirm(Boolean(s.ai.requireCancelConfirmation ?? true));
      setAutoTriggerWebhook(Boolean(s.ai.autoTriggerOnWebhook ?? true));
    }
    if (s.notifications) {
      setNotifEscalations(Boolean(s.notifications.escalationsEmail ?? true));
      setNotifDigest(Boolean(s.notifications.dailyDigest ?? true));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await api.updateSettings({
        business: { companyName, supportEmail, partnerBrandsCount: 2000, timezone: 'Asia/Kolkata' },
        ai: {
          provider: aiStatus?.provider || 'fallback',
          model: aiStatus?.model || 'gemini-2.0-flash',
          tone,
          autoTriggerOnWebhook: autoTriggerWebhook,
          requireCancelConfirmation: requireCancelConfirm,
        },
        languages: { enabled: ['en', 'hi', 'mr'], defaultLanguage: defaultLang, autoDetect: true },
        roi: { rtoCostInr: rtoCost, minRtoCostInr: 150, maxRtoCostInr: 200, currency: 'INR' },
        notifications: { escalationsEmail: notifEscalations, dailyDigest: notifDigest, whatsappFailures: true, webhookErrors: true },
      });
      setNotice({ type: 'ok', text: 'Settings persisted to MySQL database successfully.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePing = async (id: string) => {
    setNotice(null);
    try {
      const res = await api.testIntegration(id);
      setNotice({ type: 'ok', text: `${res.message} (${res.latencyMs}ms)` });
      await load();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Ping failed.' });
    }
  };

  const handleResetDemo = async () => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    if (!window.confirm('Reset all demo orders, conversations, and audit logs back to initial seed data?')) return;
    try {
      const res = await api.resetDemoData();
      setNotice({ type: 'ok', text: `Demo dataset restored (${res.seededOrders} orders, ${res.seededCases} NDR cases).` });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Reset failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Platform Settings & Integrations</h2>
          <p className="text-xs text-slate-400">Configure AI behavior, languages, RTO ROI unit cost, notifications, and TMS simulator.</p>
        </div>
        <div className="flex items-center gap-2">
          {!user && (
            <button onClick={() => setLoginModalOpen(true)} className="btn-secondary text-xs py-2">
              <Lock className="h-3.5 w-3.5 text-cyan-300" />
              Sign In to Edit
            </button>
          )}
          <button onClick={handleSave} disabled={saving} className="btn-primary text-xs py-2">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* AI Configuration */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Cpu className="h-4 w-4 text-violet-400" />
            AI Agent Configuration
          </h3>
          <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Active Provider</span>
              <span className={aiStatus?.geminiConfigured ? 'text-emerald-300 font-semibold' : 'text-violet-300 font-semibold'}>
                {aiStatus?.geminiConfigured ? 'Gemini API (Live)' : 'Deterministic Fallback Engine'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              API keys are strictly server-side (`backend/application.properties` or environment variables) and never exposed to the browser.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Response Tone</label>
            <select value={tone} onChange={(e) => setTone(e.target.value)} className="input-field text-xs">
              <option value="empathetic_concise">Empathetic & Concise (Recommended)</option>
              <option value="formal_enterprise">Formal Enterprise</option>
              <option value="friendly_conversational">Friendly Conversational</option>
            </select>
          </div>
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
            <span>Require explicit confirmation before cancellation</span>
            <input
              type="checkbox"
              checked={requireCancelConfirm}
              onChange={(e) => setRequireCancelConfirm(e.target.checked)}
              className="h-4 w-4 accent-electric-violet"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
            <span>Auto-trigger AI outreach on incoming TMS webhook</span>
            <input
              type="checkbox"
              checked={autoTriggerWebhook}
              onChange={(e) => setAutoTriggerWebhook(e.target.checked)}
              className="h-4 w-4 accent-electric-cyan"
            />
          </label>
        </div>

        {/* Business & ROI */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Building2 className="h-4 w-4 text-cyan-400" />
            Business Profile & ROI Cost
          </h3>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Organization Name</label>
            <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="input-field text-xs" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Operations Support Email</label>
            <input value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className="input-field text-xs" />
          </div>
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label className="font-medium text-slate-300">RTO Cost per Failed Shipment (INR)</label>
              <span className="font-mono font-bold text-emerald-300">₹{rtoCost}</span>
            </div>
            <input
              type="range"
              min={150}
              max={200}
              step={5}
              value={rtoCost}
              onChange={(e) => setRtoCost(Number(e.target.value))}
              className="w-full accent-electric-cyan"
            />
            <p className="text-[10px] text-slate-500 mt-1">Allowed range per problem specification: ₹150 to ₹200.</p>
          </div>
        </div>

        {/* Language & Notifications */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Globe className="h-4 w-4 text-emerald-400" />
            Languages & Notifications
          </h3>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Default Fallback Language</label>
            <select value={defaultLang} onChange={(e) => setDefaultLang(e.target.value)} className="input-field text-xs">
              <option value="en">English (EN)</option>
              <option value="hi">हिन्दी — Hindi (HI)</option>
              <option value="mr">मराठी — Marathi (MR)</option>
            </select>
          </div>
          <div className="border-t border-slate-800/80 pt-3 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Bell className="h-3.5 w-3.5 text-amber-400" /> Notification Channels
            </p>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Email alerts on human escalations</span>
              <input
                type="checkbox"
                checked={notifEscalations}
                onChange={(e) => setNotifEscalations(e.target.checked)}
                className="h-4 w-4 accent-electric-violet"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Daily RTO prevention digest</span>
              <input
                type="checkbox"
                checked={notifDigest}
                onChange={(e) => setNotifDigest(e.target.checked)}
                className="h-4 w-4 accent-electric-violet"
              />
            </label>
          </div>
        </div>

        {/* Demo Utilities */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Webhook className="h-4 w-4 text-violet-400" />
            Demo Controls & Maintenance
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Need a clean slate before presenting to evaluators? Reset the MySQL database back to the initial 22 labeled demo orders (18 NDR cases across EN/HI/MR).
          </p>
          <button onClick={handleResetDemo} className="btn-secondary text-xs hover:border-rose-500/40 hover:text-rose-200">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Dataset
          </button>
        </div>
      </div>

      {/* Integrations Status Grid */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          Connected Services & TMS Integration
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {integrations.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-800 bg-navy-950/70 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      item.status === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-slate-500 truncate">{item.endpoint_url}</p>
              </div>
              <button onClick={() => handlePing(item.id)} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
                Test Ping
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
