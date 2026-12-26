export type Language = 'en' | 'hi' | 'mr';

export type NdrReason =
  | 'customer_unavailable'
  | 'wrong_address'
  | 'did_not_place_order'
  | 'refused_delivery'
  | 'customer_unreachable';

export type NdrStatus =
  | 'pending'
  | 'ai_active'
  | 'awaiting_customer'
  | 'awaiting_confirmation'
  | 'recovered'
  | 'cancelled'
  | 'escalated'
  | 'rto_initiated';

export interface NdrCaseItem {
  id: string;
  order_id: string;
  awb_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  preferred_language: Language;
  brand_name: string;
  product_name: string;
  cod_amount: number;
  payment_mode: 'COD' | 'PREPAID';
  shipping_address: string;
  city: string;
  state: string;
  pincode: string;
  courier_partner: string;
  tms_status: string;
  scheduled_date: string | null;
  attempt_count: number;
  reason: NdrReason;
  raw_reason: string;
  status: NdrStatus;
  ai_stage: string;
  detected_language: Language;
  last_intent: string | null;
  confidence: number;
  recovery_action: string | null;
  recommendation: string | null;
  customer_last_reply: string | null;
  pending_action: string | null;
  escalation_reason: string | null;
  priority: 'high' | 'medium' | 'low';
  rto_cost_estimate: number;
  recovered_at: string | null;
  is_demo: number;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  order_id: string;
  sender: 'ai' | 'customer' | 'operator' | 'system';
  body: string;
  language: Language;
  intent: string | null;
  metadata_json: string | null;
  created_at: string;
}

export interface AgentAction {
  id: string;
  ndr_case_id: string;
  order_id: string;
  tool_name: string;
  input_json: string;
  output_json: string;
  status: 'success' | 'failed' | 'skipped';
  duration_ms: number;
  provider: string;
  created_at: string;
  brand_name?: string;
  customer_name?: string;
}

export interface AuditLogItem {
  id: string;
  entity_type: string;
  entity_id: string;
  order_id: string | null;
  actor: string;
  action: string;
  details_json: string | null;
  created_at: string;
}

export interface DeliveryAttempt {
  id: string;
  order_id: string;
  attempt_number: number;
  attempted_at: string;
  hub_name: string;
  rider_name: string;
  outcome: string;
  reason: string | null;
  notes: string | null;
}

export interface AnalyticsResponse {
  kpis: {
    totalOrders: number;
    failedDeliveries: number;
    recoveredOrders: number;
    pendingNdr: number;
    escalated: number;
    cancelled: number;
    rtoInitiated: number;
    rtoPrevented: number;
    recoveryRate: number;
    rtoCostInr: number;
    moneySavedInr: number;
    potentialSavingsInr: number;
    codValueAtRisk: number;
    codValueRecovered: number;
    demoOrdersCount: number;
    formula: {
      recoveryRate: string;
      moneySaved: string;
    };
  };
  byReason: Array<{ reason: string; total: number; recovered: number; pending: number }>;
  byLanguage: Array<{ language: string; total: number; recovered: number }>;
  byBrand: Array<{ brand: string; total: number; recovered: number; revenue_saved: number }>;
  dailyTrends: Array<{ day: string; total: number; recovered: number; escalated: number; cancelled: number; savingsInr: number }>;
  recentActivity: AuditLogItem[];
}

export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  role: 'operator' | 'admin';
}

export interface ConversationSummary {
  id: string;
  order_id: string;
  customer_name: string;
  customer_phone: string;
  brand_name: string;
  product_name: string;
  cod_amount: number;
  tms_status: string;
  scheduled_date: string | null;
  language: Language;
  state: string;
  ndr_status: NdrStatus;
  ndr_reason: NdrReason;
  pending_action: string | null;
  last_message: string | null;
  last_message_at: string | null;
}

export interface IntegrationItem {
  id: string;
  name: string;
  type: string;
  status: 'connected' | 'simulated' | 'disconnected' | 'error';
  endpoint_url: string;
  config: Record<string, unknown>;
  last_sync_at: string;
}

export interface AiStatus {
  provider: 'gemini' | 'fallback';
  geminiConfigured: boolean;
  model: string;
  supportedLanguages: Language[];
}

export const REASON_LABELS: Record<NdrReason, string> = {
  customer_unavailable: 'Customer Unavailable',
  wrong_address: 'Wrong / Incomplete Address',
  did_not_place_order: 'Did Not Place Order',
  refused_delivery: 'Refused Delivery',
  customer_unreachable: 'Customer Unreachable',
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  mr: 'मराठी (Marathi)',
};

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
