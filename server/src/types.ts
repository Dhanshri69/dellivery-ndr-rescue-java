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

export type TmsStatus =
  | 'IN_TRANSIT'
  | 'NDR_OPEN'
  | 'OUT_FOR_DELIVERY'
  | 'RESCHEDULED'
  | 'ADDRESS_UPDATED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RTO_INITIATED'
  | 'HOLD_FOR_OPERATOR';

export type AgentStage =
  | 'event_received'
  | 'validated'
  | 'case_created'
  | 'classified'
  | 'language_selected'
  | 'message_generated'
  | 'message_sent'
  | 'awaiting_reply'
  | 'reply_understood'
  | 'intent_determined'
  | 'awaiting_confirmation'
  | 'action_selected'
  | 'tool_executed'
  | 'tms_updated'
  | 'completed'
  | 'escalated';

export type CustomerIntent =
  | 'reschedule'
  | 'update_address'
  | 'confirm_order'
  | 'cancel_request'
  | 'confirm_cancel'
  | 'reject_cancel'
  | 'human_support'
  | 'greeting'
  | 'unknown';

export interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  preferred_language: Language;
  city: string;
  pincode: string;
  state: string;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: string;
  awb_number: string;
  customer_id: string;
  brand_name: string;
  product_name: string;
  payment_mode: 'COD' | 'PREPAID';
  cod_amount: number;
  shipping_address: string;
  city: string;
  state: string;
  pincode: string;
  courier_partner: string;
  tms_status: TmsStatus;
  scheduled_date: string | null;
  attempt_count: number;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

export interface NdrCaseRow {
  id: string;
  order_id: string;
  customer_id: string;
  reason: NdrReason;
  raw_reason: string;
  status: NdrStatus;
  ai_stage: AgentStage;
  detected_language: Language;
  last_intent: CustomerIntent | null;
  confidence: number;
  recovery_action: string | null;
  recommendation: string | null;
  customer_last_reply: string | null;
  pending_action: string | null;
  pending_payload: string | null;
  escalation_reason: string | null;
  priority: 'high' | 'medium' | 'low';
  rto_cost_estimate: number;
  recovered_at: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

export interface ToolResult<T = Record<string, unknown>> {
  success: boolean;
  toolName: string;
  orderId: string;
  message: string;
  data?: T;
  error?: string;
  executedAt: string;
}
