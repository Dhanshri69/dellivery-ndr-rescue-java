import crypto from 'crypto';
import { get, nowIso, run } from '../db/index.js';
import { normalizeNdrReason, updateTmsOrderStatus } from './tmsService.js';
import { writeAuditLog } from './audit.js';
import type { CustomerRow, NdrCaseRow, NdrReason, OrderRow, ToolResult } from '../types.js';

function logAgentAction(params: {
  ndrCaseId: string;
  orderId: string;
  toolName: string;
  input: Record<string, unknown>;
  output: ToolResult;
  durationMs: number;
  provider: string;
}): void {
  run(
    `INSERT INTO agent_actions (id, ndr_case_id, order_id, tool_name, input_json, output_json, status, duration_ms, provider, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `act-${crypto.randomUUID().slice(0, 10)}`,
      params.ndrCaseId,
      params.orderId,
      params.toolName,
      JSON.stringify(params.input),
      JSON.stringify(params.output),
      params.output.success ? 'success' : 'failed',
      params.durationMs,
      params.provider,
      params.output.executedAt,
    ]
  );
}

function loadCaseAndOrder(orderId: string): { order: OrderRow; customer: CustomerRow; ndrCase: NdrCaseRow } | null {
  const order = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) return null;
  const customer = get<CustomerRow>('SELECT * FROM customers WHERE id = ?', [order.customer_id]);
  const ndrCase = get<NdrCaseRow>('SELECT * FROM ndr_cases WHERE order_id = ?', [orderId]);
  if (!customer || !ndrCase) return null;
  return { order, customer, ndrCase };
}

function ensureConversation(ndrCase: NdrCaseRow): string {
  const conv = get<{ id: string }>('SELECT id FROM conversations WHERE order_id = ?', [ndrCase.order_id]);
  if (conv) return conv.id;
  const convId = `conv-${ndrCase.order_id}`;
  const ts = nowIso();
  run(
    `INSERT INTO conversations (id, ndr_case_id, order_id, customer_id, language, state, unread_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', 0, ?, ?)`,
    [convId, ndrCase.id, ndrCase.order_id, ndrCase.customer_id, ndrCase.detected_language, ts, ts]
  );
  return convId;
}

export function get_order_details(orderId: string, provider = 'fallback'): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'get_order_details',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }
  const result: ToolResult = {
    success: true,
    toolName: 'get_order_details',
    orderId,
    message: `Validated order ${orderId} for ${bundle.customer.name} (${bundle.order.brand_name}).`,
    data: {
      orderId: bundle.order.id,
      awb: bundle.order.awb_number,
      brand: bundle.order.brand_name,
      product: bundle.order.product_name,
      codAmount: bundle.order.cod_amount,
      paymentMode: bundle.order.payment_mode,
      tmsStatus: bundle.order.tms_status,
      customerName: bundle.customer.name,
      customerPhone: bundle.customer.phone,
      preferredLanguage: bundle.customer.preferred_language,
      address: bundle.order.shipping_address,
      city: bundle.order.city,
      pincode: bundle.order.pincode,
      ndrStatus: bundle.ndrCase.status,
      ndrReason: bundle.ndrCase.reason,
    },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'get_order_details',
    input: { orderId },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function classify_ndr_reason(orderId: string, provider = 'fallback'): ToolResult<{ reason: NdrReason; priority: string }> {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'classify_ndr_reason',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }
  const reason = normalizeNdrReason(bundle.ndrCase.raw_reason || bundle.ndrCase.reason);
  const priority =
    reason === 'did_not_place_order' || reason === 'refused_delivery' || bundle.order.cod_amount >= 1500
      ? 'high'
      : reason === 'wrong_address'
        ? 'high'
        : 'medium';

  run(
    `UPDATE ndr_cases SET reason = ?, priority = ?, ai_stage = 'classified', confidence = 0.92, updated_at = ? WHERE id = ?`,
    [reason, priority, executedAt, bundle.ndrCase.id]
  );

  const result: ToolResult<{ reason: NdrReason; priority: string }> = {
    success: true,
    toolName: 'classify_ndr_reason',
    orderId,
    message: `Classified NDR reason as "${reason}" (priority: ${priority}).`,
    data: { reason, priority },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'classify_ndr_reason',
    input: { orderId, rawReason: bundle.ndrCase.raw_reason },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function send_customer_message(
  orderId: string,
  message: string,
  language?: string,
  intent?: string,
  provider = 'fallback'
): ToolResult<{ messageId: string; conversationId: string }> {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'send_customer_message',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }
  const trimmed = (message || '').trim();
  if (!trimmed) {
    return {
      success: false,
      toolName: 'send_customer_message',
      orderId,
      message: 'Message body cannot be empty.',
      error: 'EMPTY_MESSAGE',
      executedAt,
    };
  }
  const convId = ensureConversation(bundle.ndrCase);
  const msgId = `msg-${crypto.randomUUID().slice(0, 10)}`;
  const lang = language || bundle.ndrCase.detected_language;

  run(
    `INSERT INTO messages (id, conversation_id, order_id, sender, body, language, intent, metadata_json, created_at)
     VALUES (?, ?, ?, 'ai', ?, ?, ?, ?, ?)`,
    [msgId, convId, orderId, trimmed, lang, intent || null, JSON.stringify({ provider }), executedAt]
  );
  run(
    `UPDATE conversations SET language = ?, last_message_at = ?, updated_at = ? WHERE id = ?`,
    [lang, executedAt, executedAt, convId]
  );
  run('UPDATE integrations SET last_sync_at = ?, updated_at = ? WHERE id = ?', [executedAt, executedAt, 'int-whatsapp-bridge']);

  const result: ToolResult<{ messageId: string; conversationId: string }> = {
    success: true,
    toolName: 'send_customer_message',
    orderId,
    message: `Delivered AI message to customer chat (${lang.toUpperCase()}).`,
    data: { messageId: msgId, conversationId: convId },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'send_customer_message',
    input: { orderId, language: lang, preview: trimmed.slice(0, 120) },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function update_delivery_address(orderId: string, address: string, provider = 'fallback'): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'update_delivery_address',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }
  const cleanAddress = (address || '').trim();
  if (cleanAddress.length < 10) {
    const errRes: ToolResult = {
      success: false,
      toolName: 'update_delivery_address',
      orderId,
      message: 'Address is too short. Please provide street, landmark, and area (at least 10 characters).',
      error: 'INVALID_ADDRESS',
      executedAt,
    };
    logAgentAction({
      ndrCaseId: bundle.ndrCase.id,
      orderId,
      toolName: 'update_delivery_address',
      input: { orderId, address: cleanAddress },
      output: errRes,
      durationMs: Date.now() - started,
      provider,
    });
    return errRes;
  }

  const prevAddress = bundle.order.shipping_address;
  run('UPDATE orders SET shipping_address = ?, updated_at = ? WHERE id = ?', [cleanAddress, executedAt, orderId]);
  const updatedOrder = updateTmsOrderStatus(orderId, 'ADDRESS_UPDATED', 'ai_agent', {
    previousAddress: prevAddress,
    newAddress: cleanAddress,
  });

  run(
    `UPDATE ndr_cases
     SET status = 'recovered', ai_stage = 'completed', recovery_action = 'update_delivery_address',
         pending_action = NULL, pending_payload = NULL, recovered_at = ?, updated_at = ?,
         recommendation = ?
     WHERE id = ?`,
    [
      executedAt,
      executedAt,
      `Address updated and synced to TMS: ${cleanAddress}`,
      bundle.ndrCase.id,
    ]
  );
  run(`UPDATE conversations SET state = 'resolved', updated_at = ? WHERE order_id = ?`, [executedAt, orderId]);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: bundle.ndrCase.id,
    orderId,
    actor: 'ai_agent',
    action: 'ADDRESS_UPDATED_AND_RECOVERED',
    details: { previousAddress: prevAddress, newAddress: cleanAddress, tmsStatus: updatedOrder.tms_status },
  });

  const result: ToolResult = {
    success: true,
    toolName: 'update_delivery_address',
    orderId,
    message: `Delivery address updated and TMS synced to ${updatedOrder.tms_status}.`,
    data: { previousAddress: prevAddress, newAddress: cleanAddress, tmsStatus: updatedOrder.tms_status },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'update_delivery_address',
    input: { orderId, address: cleanAddress },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function reschedule_delivery(orderId: string, date: string, provider = 'fallback'): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'reschedule_delivery',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }
  const cleanDate = (date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const errRes: ToolResult = {
      success: false,
      toolName: 'reschedule_delivery',
      orderId,
      message: 'Invalid reschedule date. Use YYYY-MM-DD format.',
      error: 'INVALID_DATE',
      executedAt,
    };
    logAgentAction({
      ndrCaseId: bundle.ndrCase.id,
      orderId,
      toolName: 'reschedule_delivery',
      input: { orderId, date: cleanDate },
      output: errRes,
      durationMs: Date.now() - started,
      provider,
    });
    return errRes;
  }

  run('UPDATE orders SET scheduled_date = ?, updated_at = ? WHERE id = ?', [cleanDate, executedAt, orderId]);
  const updatedOrder = updateTmsOrderStatus(orderId, 'RESCHEDULED', 'ai_agent', {
    scheduledDate: cleanDate,
  });

  run(
    `UPDATE ndr_cases
     SET status = 'recovered', ai_stage = 'completed', recovery_action = 'reschedule_delivery',
         pending_action = NULL, pending_payload = NULL, recovered_at = ?, updated_at = ?,
         recommendation = ?
     WHERE id = ?`,
    [executedAt, executedAt, `Re-attempt scheduled for ${cleanDate} and synced to TMS.`, bundle.ndrCase.id]
  );
  run(`UPDATE conversations SET state = 'resolved', updated_at = ? WHERE order_id = ?`, [executedAt, orderId]);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: bundle.ndrCase.id,
    orderId,
    actor: 'ai_agent',
    action: 'DELIVERY_RESCHEDULED',
    details: { scheduledDate: cleanDate, tmsStatus: updatedOrder.tms_status },
  });

  const result: ToolResult = {
    success: true,
    toolName: 'reschedule_delivery',
    orderId,
    message: `Delivery rescheduled to ${cleanDate} and TMS updated to ${updatedOrder.tms_status}.`,
    data: { scheduledDate: cleanDate, tmsStatus: updatedOrder.tms_status },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'reschedule_delivery',
    input: { orderId, date: cleanDate },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function confirm_delivery(orderId: string, provider = 'fallback'): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'confirm_delivery',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }

  const updatedOrder = updateTmsOrderStatus(orderId, 'OUT_FOR_DELIVERY', 'ai_agent', {
    confirmedByCustomer: true,
  });

  run(
    `UPDATE ndr_cases
     SET status = 'recovered', ai_stage = 'completed', recovery_action = 'confirm_delivery',
         pending_action = NULL, pending_payload = NULL, recovered_at = ?, updated_at = ?,
         recommendation = 'Customer explicitly confirmed order ownership & availability.'
     WHERE id = ?`,
    [executedAt, executedAt, bundle.ndrCase.id]
  );
  run(`UPDATE conversations SET state = 'resolved', updated_at = ? WHERE order_id = ?`, [executedAt, orderId]);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: bundle.ndrCase.id,
    orderId,
    actor: 'ai_agent',
    action: 'DELIVERY_CONFIRMED',
    details: { tmsStatus: updatedOrder.tms_status },
  });

  const result: ToolResult = {
    success: true,
    toolName: 'confirm_delivery',
    orderId,
    message: `Order ${orderId} confirmed by customer and pushed to TMS (${updatedOrder.tms_status}).`,
    data: { tmsStatus: updatedOrder.tms_status },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'confirm_delivery',
    input: { orderId },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function cancel_order(
  orderId: string,
  explicitlyConfirmed: boolean,
  reason = 'Customer explicitly confirmed cancellation',
  provider = 'fallback'
): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'cancel_order',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }

  if (!explicitlyConfirmed) {
    const blocked: ToolResult = {
      success: false,
      toolName: 'cancel_order',
      orderId,
      message: 'Cancellation blocked: explicit customer confirmation is required for this high-impact action.',
      error: 'CONFIRMATION_REQUIRED',
      executedAt,
    };
    logAgentAction({
      ndrCaseId: bundle.ndrCase.id,
      orderId,
      toolName: 'cancel_order',
      input: { orderId, explicitlyConfirmed: false },
      output: blocked,
      durationMs: Date.now() - started,
      provider,
    });
    return blocked;
  }

  const updatedOrder = updateTmsOrderStatus(orderId, 'CANCELLED', 'ai_agent', {
    cancellationReason: reason,
    explicitlyConfirmed: true,
  });

  run(
    `UPDATE ndr_cases
     SET status = 'cancelled', ai_stage = 'completed', recovery_action = 'cancel_order',
         pending_action = NULL, pending_payload = NULL, updated_at = ?,
         recommendation = ?
     WHERE id = ?`,
    [executedAt, `Cancelled after explicit confirmation: ${reason}`, bundle.ndrCase.id]
  );
  run(`UPDATE conversations SET state = 'closed', updated_at = ? WHERE order_id = ?`, [executedAt, orderId]);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: bundle.ndrCase.id,
    orderId,
    actor: 'ai_agent',
    action: 'ORDER_CANCELLED_CONFIRMED',
    details: { reason, tmsStatus: updatedOrder.tms_status },
  });

  const result: ToolResult = {
    success: true,
    toolName: 'cancel_order',
    orderId,
    message: `Order ${orderId} cancelled after explicit customer confirmation; TMS set to CANCELLED.`,
    data: { tmsStatus: updatedOrder.tms_status, reason },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'cancel_order',
    input: { orderId, explicitlyConfirmed: true, reason },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}

export function escalate_to_human(orderId: string, reason = 'Unresolved by AI agent', provider = 'fallback'): ToolResult {
  const started = Date.now();
  const executedAt = nowIso();
  const bundle = loadCaseAndOrder(orderId);
  if (!bundle) {
    return {
      success: false,
      toolName: 'escalate_to_human',
      orderId,
      message: `Order ${orderId} not found.`,
      error: 'ORDER_NOT_FOUND',
      executedAt,
    };
  }

  const updatedOrder = updateTmsOrderStatus(orderId, 'HOLD_FOR_OPERATOR', 'ai_agent', {
    escalationReason: reason,
  });

  run(
    `UPDATE ndr_cases
     SET status = 'escalated', ai_stage = 'escalated', recovery_action = 'escalate_to_human',
         escalation_reason = ?, pending_action = NULL, pending_payload = NULL, updated_at = ?,
         recommendation = 'Escalated to human operator queue. Review conversation history before dispatch.'
     WHERE id = ?`,
    [reason, executedAt, bundle.ndrCase.id]
  );
  run(`UPDATE conversations SET state = 'escalated', updated_at = ? WHERE order_id = ?`, [executedAt, orderId]);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: bundle.ndrCase.id,
    orderId,
    actor: 'ai_agent',
    action: 'CASE_ESCALATED_TO_HUMAN',
    details: { reason, tmsStatus: updatedOrder.tms_status },
  });

  const result: ToolResult = {
    success: true,
    toolName: 'escalate_to_human',
    orderId,
    message: `Case escalated to human operator; TMS status set to ${updatedOrder.tms_status}.`,
    data: { tmsStatus: updatedOrder.tms_status, escalationReason: reason },
    executedAt,
  };
  logAgentAction({
    ndrCaseId: bundle.ndrCase.id,
    orderId,
    toolName: 'escalate_to_human',
    input: { orderId, reason },
    output: result,
    durationMs: Date.now() - started,
    provider,
  });
  return result;
}
