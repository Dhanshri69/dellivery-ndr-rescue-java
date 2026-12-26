import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Calendar,
  Check,
  CheckCheck,
  Headphones,
  MapPin,
  Package,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import {
  formatInr,
  LANGUAGE_LABELS,
  type ChatMessage,
  type ConversationSummary,
  type Language,
  type NdrCaseItem,
} from '../types';
import { LanguageBadge, StatusBadge, TmsBadge } from '../components/StatusBadge';

const QUICK_REPLIES: Record<Language, { reschedule: string; address: string; confirm: string; cancel: string; human: string }> = {
  en: {
    reschedule: 'Please reschedule delivery to tomorrow',
    address: 'I want to update my delivery address',
    confirm: 'Yes, I confirm I want this order',
    cancel: 'I want to cancel this order',
    human: 'Connect me to human support',
  },
  hi: {
    reschedule: 'कृपया कल डिलीवरी दोबारा शेड्यूल करें',
    address: 'मुझे अपना डिलीवरी पता अपडेट करना है',
    confirm: 'हाँ, मुझे यह ऑर्डर चाहिए',
    cancel: 'मुझे यह ऑर्डर रद्द करना है',
    human: 'मुझे कस्टमर सपोर्ट से बात करनी है',
  },
  mr: {
    reschedule: 'कृपया उद्या डिलिव्हरी पुन्हा शेड्यूल करा',
    address: 'मला माझा डिलिव्हरी पत्ता अपडेट करायचा आहे',
    confirm: 'हो, मला ही ऑर्डर हवी आहे',
    cancel: 'मला ही ऑर्डर रद्द करायची आहे',
    human: 'मला सपोर्ट टीमशी बोलायचे आहे',
  },
};

export function CustomerChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialOrderId = searchParams.get('orderId') || '';

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState(initialOrderId);
  const [order, setOrder] = useState<NdrCaseItem | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [language, setLanguage] = useState<Language>('en');
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [startingAi, setStartingAi] = useState(false);
  const [error, setError] = useState('');
  const [lastTools, setLastTools] = useState<Array<{ toolName: string; success: boolean; message: string }>>([]);

  // Inline action panels
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
  const [showAddress, setShowAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    const res = await api.getConversations();
    setConversations(res.conversations);
    if (!selectedOrderId && res.conversations.length > 0) {
      const target = initialOrderId || res.conversations[0].order_id;
      setSelectedOrderId(target);
    }
  };

  const loadChat = async (orderId: string) => {
    setError('');
    try {
      const res = await api.getChat(orderId);
      setOrder(res.order);
      setMessages(res.messages);
      setLanguage(res.order.detected_language || 'en');
      setAddressDraft(res.order.shipping_address || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (selectedOrderId) {
      loadChat(selectedOrderId);
      setSearchParams({ orderId: selectedOrderId }, { replace: true });
      setLastTools([]);
      setShowReschedule(false);
      setShowAddress(false);
    }
  }, [selectedOrderId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  const sendMessage = async (opts: {
    text: string;
    explicitDate?: string;
    explicitAddress?: string;
    explicitAction?: 'confirm_cancel' | 'reject_cancel' | 'request_cancel' | 'human_support' | 'confirm_order';
  }) => {
    if (!selectedOrderId || !opts.text.trim()) return;
    setError('');
    setInput('');
    setTyping(true);
    setLastTools([]);
    try {
      const res = await api.sendChatMessage({
        orderId: selectedOrderId,
        message: opts.text,
        language,
        explicitDate: opts.explicitDate,
        explicitAddress: opts.explicitAddress,
        explicitAction: opts.explicitAction,
      });
      setLastTools(res.toolsExecuted);
      await loadChat(selectedOrderId);
      await loadConversations();
      setShowReschedule(false);
      setShowAddress(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setTyping(false);
    }
  };

  const handleLanguageChange = async (nextLang: Language) => {
    setLanguage(nextLang);
    if (!selectedOrderId) return;
    try {
      await api.setChatLanguage(selectedOrderId, nextLang);
    } catch {
      // non-fatal
    }
  };

  const handleTriggerOutreach = async () => {
    if (!selectedOrderId) return;
    setStartingAi(true);
    setError('');
    try {
      await api.triggerAgent(selectedOrderId, language);
      await loadChat(selectedOrderId);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger AI outreach.');
    } finally {
      setStartingAi(false);
    }
  };

  const qr = QUICK_REPLIES[language];
  const awaitingCancel = order?.pending_action === 'cancel_order' || order?.status === 'awaiting_confirmation';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-140px)]">
      {/* Conversations List */}
      <div className="glass-card rounded-2xl p-3 lg:col-span-4 xl:col-span-3 flex flex-col max-h-[760px]">
        <div className="px-2 py-2 border-b border-slate-800/80 mb-2">
          <h2 className="font-display text-sm font-bold text-white">Dellivery Assist Threads</h2>
          <p className="text-[11px] text-slate-400">WhatsApp-style recovery simulator</p>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          {conversations.map((cv) => {
            const active = cv.order_id === selectedOrderId;
            return (
              <button
                key={cv.id}
                onClick={() => setSelectedOrderId(cv.order_id)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-electric-cyan/50 bg-electric-cyan/10'
                    : 'border-slate-800/70 bg-navy-950/45 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">{cv.customer_name}</span>
                  <span className="font-mono text-[10px] text-cyan-300 shrink-0">{cv.order_id}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                  {cv.last_message || 'No messages yet — tap to start AI outreach'}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-1.5">
                  <StatusBadge status={cv.ndr_status} />
                  <span className="text-[10px] uppercase font-mono text-slate-500">{cv.language}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="glass-card rounded-2xl lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden min-h-[640px] max-h-[760px]">
        {/* Chat Header */}
        {order && (
          <div className="border-b border-slate-800/80 bg-navy-950/75 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/80 to-cyan-500/80 font-display text-sm font-bold text-white shadow-glow-cyan">
                {order.customer_name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white">{order.customer_name}</span>
                  <span className="font-mono text-xs text-cyan-300">{order.order_id}</span>
                  <TmsBadge status={order.tms_status} />
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  {order.brand_name} · {order.product_name} · <strong className="text-slate-200">{formatInr(order.cod_amount)} COD</strong>
                </p>
              </div>
            </div>

            {/* Language Selector */}
            <div className="inline-flex items-center rounded-xl border border-slate-700/80 bg-navy-900/90 p-1">
              {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  onClick={() => handleLanguageChange(lang)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    language === lang
                      ? 'bg-gradient-to-r from-violet-500 to-cyan-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {LANGUAGE_LABELS[lang].split(' ')[0]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Order Context Strip */}
        {order && (
          <div className="bg-navy-900/60 border-b border-slate-800/60 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <div className="flex items-center gap-2 min-w-0">
              <Package className="h-3.5 w-3.5 text-violet-400 shrink-0" />
              <span className="truncate">
                {order.shipping_address}, {order.city} - {order.pincode}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {order.scheduled_date && (
                <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-emerald-300 font-mono">
                  Slot: {order.scheduled_date}
                </span>
              )}
              <LanguageBadge language={language} />
            </div>
          </div>
        )}

        {/* Messages Stream */}
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(124,92,255,0.06), transparent 45%), radial-gradient(circle at 80% 80%, rgba(34,211,238,0.06), transparent 45%)',
          }}
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-4">
                <Bot className="h-8 w-8 text-cyan-300" />
              </div>
              <h3 className="font-display text-base font-bold text-white">No outreach sent yet</h3>
              <p className="max-w-sm text-xs text-slate-400">
                Trigger the AI agent to send a personalized {LANGUAGE_LABELS[language]} recovery message for{' '}
                <strong className="text-cyan-300">{selectedOrderId}</strong>.
              </p>
              <button onClick={handleTriggerOutreach} disabled={startingAi} className="btn-primary text-xs">
                {startingAi ? 'Generating Outreach...' : `Trigger AI Outreach (${language.toUpperCase()})`}
              </button>
            </div>
          ) : (
            <>
              {messages.map((m) => {
                const isCustomer = m.sender === 'customer';
                return (
                  <div key={m.id} className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-lg ${
                        isCustomer
                          ? 'bg-gradient-to-br from-emerald-600/85 to-teal-700/85 text-white rounded-br-sm border border-emerald-400/25'
                          : 'bg-slate-800/90 text-slate-100 rounded-bl-sm border border-slate-700/70'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[10px] opacity-75">
                        <span className="font-semibold">{isCustomer ? order?.customer_name || 'Customer' : 'Dellivery AI Assist'}</span>
                        {m.intent && (
                          <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
                            {m.intent}
                          </span>
                        )}
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70">
                        <span>
                          {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {isCustomer ? <CheckCheck className="h-3 w-3 text-cyan-200" /> : <Check className="h-3 w-3" />}
                      </div>
                    </div>
                  </div>
                );
              })}

              {typing && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border border-slate-700/70 bg-slate-800/90 px-4 py-3 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-cyan-400 animate-bounce" />
                    <span className="h-2 w-2 rounded-full bg-violet-400 animate-bounce [animation-delay:120ms]" />
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:240ms]" />
                    <span className="ml-2 text-[11px] text-slate-400">Dellivery AI is thinking...</span>
                  </div>
                </div>
              )}

              {/* Explicit High-Impact Cancellation Confirmation Banner */}
              {awaitingCancel && (
                <div className="mx-auto max-w-md rounded-2xl border border-rose-500/45 bg-rose-500/10 p-4 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-rose-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    <div>
                      <p className="font-bold">Explicit Cancellation Confirmation Required</p>
                      <p className="text-rose-100/80 mt-0.5">
                        Cancelling a COD order is high-impact. Confirm only if you truly do not want {order?.order_id}.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => sendMessage({ text: 'YES CANCEL', explicitAction: 'confirm_cancel' })}
                      className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-500 py-2 text-xs font-semibold text-white transition"
                    >
                      Confirm Cancel
                    </button>
                    <button
                      onClick={() => sendMessage({ text: 'Keep order', explicitAction: 'reject_cancel' })}
                      className="flex-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 py-2 text-xs font-semibold text-emerald-200 transition"
                    >
                      Keep Order
                    </button>
                  </div>
                </div>
              )}

              {/* Real Backend Tool Receipts */}
              {lastTools.length > 0 && (
                <div className="mx-auto max-w-xl rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 space-y-1 text-[11px]">
                  <p className="font-semibold text-violet-200">Verified Backend Tool Executions:</p>
                  {lastTools.map((t, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-slate-200">
                      <span className="font-mono text-cyan-300">{t.toolName}</span>
                      <span className={t.success ? 'text-emerald-300 truncate' : 'text-rose-300 truncate'}>
                        {t.success ? '✓ ' : '✗ '}
                        {t.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Inline Reschedule / Address Modals */}
        {showReschedule && (
          <div className="border-t border-slate-800 bg-navy-900/95 px-4 py-3 flex flex-wrap items-center gap-2.5">
            <Calendar className="h-4 w-4 text-cyan-300" />
            <span className="text-xs font-medium text-slate-200">Pick new delivery date:</span>
            <input
              type="date"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="input-field py-1.5 text-xs w-auto"
            />
            <button
              onClick={() =>
                sendMessage({
                  text: `Please reschedule delivery to ${rescheduleDate}`,
                  explicitDate: rescheduleDate,
                })
              }
              className="btn-primary py-1.5 px-3 text-xs"
            >
              Confirm Slot
            </button>
            <button onClick={() => setShowReschedule(false)} className="btn-secondary py-1.5 px-2.5 text-xs">
              Cancel
            </button>
          </div>
        )}

        {showAddress && (
          <div className="border-t border-slate-800 bg-navy-900/95 px-4 py-3 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={addressDraft}
              onChange={(e) => setAddressDraft(e.target.value)}
              placeholder="Enter complete flat/house no, street, landmark, city..."
              className="input-field py-2 text-xs flex-1"
            />
            <div className="flex gap-2">
              <button
                onClick={() =>
                  sendMessage({
                    text: `Updated address: ${addressDraft}`,
                    explicitAddress: addressDraft,
                  })
                }
                disabled={addressDraft.trim().length < 10}
                className="btn-primary py-2 px-3 text-xs"
              >
                Update Address
              </button>
              <button onClick={() => setShowAddress(false)} className="btn-secondary py-2 px-2.5 text-xs">
                Close
              </button>
            </div>
          </div>
        )}

        {/* Quick Reply Bar */}
        <div className="border-t border-slate-800/80 bg-navy-950/75 px-4 py-2.5 flex flex-wrap gap-1.5">
          <button
            onClick={() => setShowReschedule((s) => !s)}
            className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
          >
            <Calendar className="h-3 w-3" /> Reschedule
          </button>
          <button
            onClick={() => setShowAddress((s) => !s)}
            className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/20"
          >
            <MapPin className="h-3 w-3" /> Update Address
          </button>
          <button
            onClick={() => sendMessage({ text: qr.confirm, explicitAction: 'confirm_order' })}
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
          >
            <ShieldCheck className="h-3 w-3" /> Confirm Order
          </button>
          <button
            onClick={() => sendMessage({ text: qr.cancel })}
            className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/20"
          >
            <XCircle className="h-3 w-3" /> Cancel Order
          </button>
          <button
            onClick={() => sendMessage({ text: qr.human, explicitAction: 'human_support' })}
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
          >
            <Headphones className="h-3 w-3" /> Human Support
          </button>
        </div>

        {error && (
          <div className="bg-rose-500/15 border-t border-rose-500/30 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage({ text: input });
          }}
          className="border-t border-slate-800 bg-navy-950/90 px-4 py-3 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'हिंदी या English में संदेश लिखें...'
                : language === 'mr'
                  ? 'मराठी किंवा English मध्ये संदेश लिहा...'
                  : 'Reply as the customer in English, Hindi, or Marathi...'
            }
            className="input-field py-2.5 text-sm flex-1"
          />
          <button type="submit" disabled={typing || !input.trim()} className="btn-primary py-2.5 px-4">
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
