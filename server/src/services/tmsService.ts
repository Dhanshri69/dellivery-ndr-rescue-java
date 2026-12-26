import crypto from 'crypto';
import { get, nowIso, run } from '../db/index.js';
import { writeAuditLog } from './audit.js';
import type { Language, NdrReason, OrderRow, TmsStatus } from '../types.js';

export function normalizeNdrReason(raw: string): NdrReason {
  const s = (raw || '').toLowerCase().trim();
  if (
    s.includes('wrong') ||
    s.includes('incomplete') ||
    s.includes('address') ||
    s.includes('addr') ||
    s.includes('landmark') ||
    s.includes('pincode') ||
    s.includes('gate') ||
    s.includes('पता') ||
    s.includes('पत्ता')
  ) {
    return 'wrong_address';
  }
  if (
    s.includes('did_not_place') ||
    s.includes('not placed') ||
    s.includes('not ordered') ||
    s.includes('not_ordered') ||
    s.includes('fake') ||
    s.includes('fraud') ||
    s.includes('unaware')
  ) {
    return 'did_not_place_order';
  }
  if (
    s.includes('refuse') ||
    s.includes('rejected') ||
    s.includes('declined') ||
    s.includes('denied') ||
    s.includes('cod_dispute') ||
    s.includes('cancel')
  ) {
    return 'refused_delivery';
  }
  if (
    s.includes('unreachable') ||
    s.includes('not answered') ||
    s.includes('no response') ||
    s.includes('switched off') ||
    s.includes('phone') ||
    s.includes('call')
  ) {
    return 'customer_unreachable';
  }
  return 'customer_unavailable';
}

export function normalizeLanguage(raw?: string | null, city?: string, state?: string): Language {
  const s = (raw || '').toLowerCase().trim();
  if (s === 'mr' || s.startsWith('marathi') || s.includes('मराठी')) return 'mr';
  if (s === 'hi' || s.startsWith('hindi') || s.includes('हिंदी') || s.includes('हिन्दी')) return 'hi';
  if (s === 'en' || s.startsWith('english')) return 'en';

  const geo = `${city || ''} ${state || ''}`.toLowerCase();
  if (geo.includes('maharashtra') || geo.includes('pune') || geo.includes('nashik') || geo.includes('thane') || geo.includes('nagpur')) {
    return 'mr';
  }
  if (
    geo.includes('delhi') ||
    geo.includes('jaipur') ||
    geo.includes('lucknow') ||
    geo.includes('noida') ||
    geo.includes('indore') ||
    geo.includes('uttar pradesh') ||
    geo.includes('rajasthan') ||
    geo.includes('madhya pradesh')
  ) {
    return 'hi';
  }
  return 'en';
}

export function getConfiguredRtoCost(): number {
  const row = get<{ value_json: string }>('SELECT value_json FROM settings WHERE key = ?', ['roi']);
  if (!row) return 175;
  try {
    const parsed = JSON.parse(row.value_json) as { rtoCostInr?: number };
    const val = Number(parsed.rtoCostInr);
    if (Number.isFinite(val) && val >= 150 && val <= 200) return Math.round(val);
  } catch {
    // ignore malformed settings JSON
  }
  return 175;
}

export function updateTmsOrderStatus(
  orderId: string,
  newStatus: TmsStatus,
  actor: string,
  details?: Record<string, unknown>
): OrderRow {
  const existing = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!existing) {
    throw new Error(`Order ${orderId} not found in TMS.`);
  }
  const ts = nowIso();
  run('UPDATE orders SET tms_status = ?, updated_at = ? WHERE id = ?', [newStatus, ts, orderId]);
  run('UPDATE integrations SET last_sync_at = ?, updated_at = ? WHERE id = ?', [ts, ts, 'int-tms-sim']);

  writeAuditLog({
    entityType: 'order',
    entityId: orderId,
    orderId,
    actor,
    action: 'TMS_STATUS_UPDATED',
    details: {
      previousStatus: existing.tms_status,
      newStatus,
      ...(details || {}),
    },
  });

  const updated = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!updated) throw new Error('Failed to reload updated order.');
  return updated;
}

export interface TmsWebhookInput {
  eventId?: string;
  eventType?: string;
  orderId: string;
  awbNumber?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  preferredLanguage?: string;
  brandName?: string;
  productName?: string;
  paymentMode?: 'COD' | 'PREPAID';
  codAmount?: number;
  shippingAddress: string;
  city: string;
  state?: string;
  pincode: string;
  courierPartner?: string;
  reason: string;
  notes?: string;
  hubName?: string;
  riderName?: string;
  isDemo?: boolean;
}

export interface TmsWebhookResult {
  duplicate: boolean;
  eventId: string;
  orderId: string;
  ndrCaseId: string;
  reason: NdrReason;
  language: Language;
  message: string;
}

export function ingestNdrWebhook(input: TmsWebhookInput): TmsWebhookResult {
  const eventType = input.eventType || 'NDR_CREATED';
  const idempotencyKey =
    input.eventId?.trim() ||
    `${eventType}:${input.orderId.trim()}:${input.reason.trim().toLowerCase().slice(0, 48)}`;

  const existingEvent = get<{ id: string; order_id: string | null; response_json: string | null }>(
    'SELECT id, order_id, response_json FROM webhook_events WHERE idempotency_key = ?',
    [idempotencyKey]
  );

  if (existingEvent) {
    const parsed = existingEvent.response_json ? JSON.parse(existingEvent.response_json) : {};
    writeAuditLog({
      entityType: 'webhook',
      entityId: existingEvent.id,
      orderId: input.orderId,
      actor: 'tms_webhook',
      action: 'DUPLICATE_WEBHOOK_IGNORED',
      details: { idempotencyKey },
    });
    return {
      duplicate: true,
      eventId: existingEvent.id,
      orderId: input.orderId,
      ndrCaseId: parsed.ndrCaseId || `ndr-${input.orderId}`,
      reason: parsed.reason || normalizeNdrReason(input.reason),
      language: parsed.language || 'en',
      message: 'Duplicate NDR webhook event ignored via idempotency check.',
    };
  }

  const ts = nowIso();
  const reason = normalizeNdrReason(input.reason);
  const language = normalizeLanguage(input.preferredLanguage, input.city, input.state);
  const isDemoInt = input.isDemo === false ? 0 : 1;
  const rtoCost = getConfiguredRtoCost();

  // Upsert customer
  let customer = get<{ id: string }>('SELECT id FROM customers WHERE phone = ?', [input.customerPhone.trim()]);
  const customerId = customer?.id || `cust-${crypto.randomUUID().slice(0, 8)}`;
  if (!customer) {
    run(
      `INSERT INTO customers (id, name, phone, email, preferred_language, city, pincode, state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        customerId,
        input.customerName.trim(),
        input.customerPhone.trim(),
        input.customerEmail?.trim() || null,
        language,
        input.city.trim(),
        input.pincode.trim(),
        (input.state || 'Maharashtra').trim(),
        ts,
        ts,
      ]
    );
  }

  // Upsert order
  const orderId = input.orderId.trim();
  const existingOrder = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!existingOrder) {
    const awb = input.awbNumber?.trim() || `AWB${Date.now().toString().slice(-9)}`;
    run(
      `INSERT INTO orders (
        id, awb_number, customer_id, brand_name, product_name, payment_mode, cod_amount,
        shipping_address, city, state, pincode, courier_partner, tms_status, scheduled_date,
        attempt_count, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NDR_OPEN', NULL, 1, ?, ?, ?)`,
      [
        orderId,
        awb,
        customerId,
        input.brandName?.trim() || 'Partner D2C Brand',
        input.productName?.trim() || 'COD Parcel',
        input.paymentMode || 'COD',
        Number(input.codAmount || 0),
        input.shippingAddress.trim(),
        input.city.trim(),
        (input.state || 'Maharashtra').trim(),
        input.pincode.trim(),
        input.courierPartner?.trim() || 'Dellivery Express',
        isDemoInt,
        ts,
        ts,
      ]
    );
  } else {
    run(
      `UPDATE orders SET tms_status = 'NDR_OPEN', attempt_count = attempt_count + 1, updated_at = ? WHERE id = ?`,
      [ts, orderId]
    );
  }

  // Delivery attempt log
  const attemptsRow = get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM delivery_attempts WHERE order_id = ?', [orderId]);
  const attemptNo = Number(attemptsRow?.cnt || 0) + 1;
  run(
    `INSERT INTO delivery_attempts (id, order_id, attempt_number, attempted_at, hub_name, rider_name, outcome, reason, notes)
     VALUES (?, ?, ?, ?, ?, ?, 'FAILED_NDR', ?, ?)`,
    [
      `att-${crypto.randomUUID().slice(0, 8)}`,
      orderId,
      attemptNo,
      ts,
      input.hubName || `${input.city} Hub`,
      input.riderName || 'Field Rider',
      reason,
      input.notes || input.reason,
    ]
  );

  // Upsert NDR case
  const existingCase = get<{ id: string }>('SELECT id FROM ndr_cases WHERE order_id = ?', [orderId]);
  const ndrCaseId = existingCase?.id || `ndr-${orderId}`;
  const priority =
    reason === 'did_not_place_order' || reason === 'refused_delivery' || Number(input.codAmount || 0) >= 1500
      ? 'high'
      : 'medium';

  if (!existingCase) {
    run(
      `INSERT INTO ndr_cases (
        id, order_id, customer_id, reason, raw_reason, status, ai_stage, detected_language,
        confidence, recommendation, priority, rto_cost_estimate, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', 'validated', ?, 0.85, ?, ?, ?, ?, ?, ?)`,
      [
        ndrCaseId,
        orderId,
        customerId,
        reason,
        input.reason,
        language,
        `Automated recovery recommended for ${reason.replace(/_/g, ' ')} in ${language.toUpperCase()}.`,
        priority,
        rtoCost,
        isDemoInt,
        ts,
        ts,
      ]
    );

    run(
      `INSERT INTO conversations (id, ndr_case_id, order_id, customer_id, language, state, unread_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', 0, ?, ?)`,
      [`conv-${orderId}`, ndrCaseId, orderId, customerId, language, ts, ts]
    );
  } else {
    run(
      `UPDATE ndr_cases SET reason = ?, raw_reason = ?, status = 'pending', ai_stage = 'validated', updated_at = ? WHERE id = ?`,
      [reason, input.reason, ts, ndrCaseId]
    );
  }

  const webhookRowId = `wh-${crypto.randomUUID().slice(0, 10)}`;
  const responsePayload = {
    ndrCaseId,
    orderId,
    reason,
    language,
    status: 'pending',
  };

  run(
    `INSERT INTO webhook_events (id, idempotency_key, event_type, order_id, payload_json, status, response_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'processed', ?, ?)`,
    [webhookRowId, idempotencyKey, eventType, orderId, JSON.stringify(input), JSON.stringify(responsePayload), ts]
  );

  run('UPDATE integrations SET last_sync_at = ?, updated_at = ? WHERE id = ?', [ts, ts, 'int-tms-sim']);

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: ndrCaseId,
    orderId,
    actor: 'tms_webhook',
    action: 'NDR_CASE_CREATED',
    details: { eventId: webhookRowId, reason, language, idempotencyKey },
  });

  return {
    duplicate: false,
    eventId: webhookRowId,
    orderId,
    ndrCaseId,
    reason,
    language,
    message: 'NDR event validated and recovery case created successfully.',
  };
}
