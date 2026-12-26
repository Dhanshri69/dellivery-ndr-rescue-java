import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Cpu,
  MessageSquare,
  Play,
  ShieldAlert,
  Terminal,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { formatTimeAgo, type AgentAction, type AiStatus, type NdrCaseItem } from '../types';
import { LanguageBadge, ReasonLabel, StatusBadge, TmsBadge } from '../components/StatusBadge';

const WORKFLOW_STEPS = [
  { key: 'event_received', label: 'Receive NDR Event' },
  { key: 'validated', label: 'Validate Order' },
  { key: 'classified', label: 'Classify Reason' },
  { key: 'language_selected', label: 'Select Language' },
  { key: 'awaiting_reply', label: 'Send Chat Message' },
  { key: 'intent_determined', label: 'Understand Reply' },
  { key: 'completed', label: 'Execute Tool & TMS' },
];

function getStepIndex(stage: string, status: string): number {
  if (status === 'recovered' || status === 'cancelled' || stage === 'completed') return 6;
  if (status === 'escalated') return 5;
  if (stage === 'intent_determined' || stage === 'awaiting_confirmation') return 5;
  if (stage === 'awaiting_reply' || status === 'awaiting_customer') return 4;
  if (stage === 'language_selected' || status === 'ai_active') return 3;
  if (stage === 'classified') return 2;
  if (stage === 'validated') return 1;
  return 0;
}

export function AgentConsolePage() {
  const navigate = useNavigate();
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [cases, setCases] = useState<NdrCaseItem[]>([]);
  const [actions, setActions] = useState<AgentAction[]>([]);
  const [totalTools, setTotalTools] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    const res = await api.getAgentActivity();
    setAi(res.ai);
    setCases(res.cases);
    setActions(res.recentActions);
    setTotalTools(res.totalToolExecutions);
    if (!selectedOrderId && res.cases.length > 0) {
      setSelectedOrderId(res.cases[0].order_id);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedCase = cases.find((c) => c.order_id === selectedOrderId) || cases[0];
  const caseActions = selectedCase ? actions.filter((a) => a.order_id === selectedCase.order_id) : [];
  const activeStepIdx = selectedCase ? getStepIndex(selectedCase.ai_stage, selectedCase.status) : 0;

  const triggerAgent = async () => {
    if (!selectedCase) return;
    setBusy(true);
    setFeedback('');
    try {
      const res = await api.triggerAgent(selectedCase.order_id);
      setFeedback(`Agent dispatched ${res.language.toUpperCase()} message via ${res.provider}: "${res.messageSent}"`);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to run agent.');
    } finally {
      setBusy(false);
    }
  };

  const escalateCase = async () => {
    if (!selectedCase) return;
    setBusy(true);
    try {
      await api.escalateNdr(selectedCase.order_id, 'Escalated by operator from AI Agent Console');
      setFeedback(`Case ${selectedCase.order_id} escalated and placed on HOLD_FOR_OPERATOR in TMS.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Engine Banner */}
      <div className="glass-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 border border-violet-500/40 p-3">
            <Cpu className="h-6 w-6 text-cyan-300" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Stateful AI Agent Console</h2>
            <p className="text-xs text-slate-400">
              Provider:{' '}
              <strong className={ai?.geminiConfigured ? 'text-emerald-300' : 'text-violet-300'}>
                {ai?.geminiConfigured ? `Gemini Live (${ai.model})` : 'Deterministic Multilingual Fallback (EN/HI/MR)'}
              </strong>{' '}
              · {totalTools} total validated tool executions logged
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Zap className="h-3.5 w-3.5" />8 Backend Tools Ready
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Live Case Selector */}
        <div className="glass-card rounded-2xl p-4 xl:col-span-4 space-y-3 max-h-[680px] overflow-y-auto">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
            Active NDR Cases ({cases.length})
          </h3>
          {cases.map((c) => {
            const active = selectedCase?.order_id === c.order_id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setSelectedOrderId(c.order_id);
                  setFeedback('');
                }}
                className={`w-full rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-electric-cyan/50 bg-electric-cyan/10 shadow-glow-cyan'
                    : 'border-slate-800/80 bg-navy-950/50 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-cyan-300">{c.order_id}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 text-xs font-medium text-slate-100">{c.customer_name}</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <LanguageBadge language={c.detected_language} />
                  <span className="text-[10px] text-slate-500">{formatTimeAgo(c.updated_at)}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active Workflow Inspector */}
        <div className="xl:col-span-8 space-y-5">
          {selectedCase && (
            <>
              {/* State Machine Pipeline */}
              <div className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-bold text-white">{selectedCase.order_id}</h3>
                      <TmsBadge status={selectedCase.tms_status} />
                      <LanguageBadge language={selectedCase.detected_language} />
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedCase.customer_name} · {selectedCase.brand_name} · <ReasonLabel reason={selectedCase.reason} />
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={triggerAgent} disabled={busy} className="btn-primary py-2 text-xs">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {busy ? 'Executing...' : 'Run AI Outreach'}
                    </button>
                    <button
                      onClick={() => navigate(`/chat?orderId=${encodeURIComponent(selectedCase.order_id)}`)}
                      className="btn-secondary py-2 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-cyan-300" />
                      Open Chat
                    </button>
                    <button onClick={escalateCase} disabled={busy} className="btn-secondary py-2 text-xs hover:border-rose-500/40">
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                      Escalate
                    </button>
                  </div>
                </div>

                {/* Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const done = idx <= activeStepIdx;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-xl border p-2.5 text-center transition ${
                          done
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-slate-800 bg-navy-950/60 text-slate-500'
                        }`}
                      >
                        <div className="mx-auto mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-current/15">
                          {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="text-[10px]">{idx + 1}</span>}
                        </div>
                        <p className="text-[10px] font-semibold leading-tight">{step.label}</p>
                      </div>
                    );
                  })}
                </div>

                {feedback && (
                  <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100">
                    {feedback}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-3">
                    <p className="text-slate-500">Detected Intent</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-violet-300">
                      {selectedCase.last_intent || 'awaiting_reply'}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Confidence: {Math.round((selectedCase.confidence || 0) * 100)}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-3">
                    <p className="text-slate-500">Customer Last Reply</p>
                    <p className="mt-1 text-slate-200 line-clamp-2">
                      {selectedCase.customer_last_reply || 'No reply received yet.'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-3">
                    <p className="text-slate-500">AI Recommendation</p>
                    <p className="mt-1 text-cyan-200 line-clamp-3">
                      {selectedCase.recommendation || 'Trigger AI agent to classify and send outreach.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tool Execution Logs */}
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-violet-400" />
                    Validated Tool Execution Logs
                  </h3>
                  <span className="text-xs text-slate-400">
                    {caseActions.length > 0 ? `${caseActions.length} for ${selectedCase.order_id}` : `Showing latest global`}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {(caseActions.length > 0 ? caseActions : actions.slice(0, 12)).map((act) => (
                    <div key={act.id} className="rounded-xl border border-slate-800/80 bg-navy-950/75 p-3.5 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Bot className="h-3.5 w-3.5 text-cyan-400" />
                          <span className="font-mono font-bold text-violet-300">{act.tool_name}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {act.order_id}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="text-slate-500">{act.provider}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              act.status === 'success'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {act.status} · {act.duration_ms}ms
                          </span>
                        </div>
                      </div>
                      <pre className="rounded-lg bg-black/40 p-2.5 font-mono text-[10px] text-slate-300 overflow-x-auto">
                        {act.output_json}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
