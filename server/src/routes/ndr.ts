import { Router } from 'express';
import { z } from 'zod';
import { all, get, nowIso, run } from '../db/index.js';
import { ingestNdrWebhook } from '../services/tmsService.js';
import { triggerAgentForOrder } from '../services/agentWorkflow.js';
import { escalate_to_human } from '../services/tools.js';
import { importPilotDataset, parseCsv } from '../services/importer.js';
import { writeAuditLog } from '../services/audit.js';
import type { NdrStatus } from '../types.js';

const router = Router();

const webhookSchema = z.object({
  eventId: z.string().optional(),
  eventType: z.string().optional(),
  orderId: z.string().min(2),
  awbNumber: z.string().optional(),
  customerName: z.string().min(1),
  customerPhone: z.string().min(6),
  customerEmail: z.string().optional(),
  preferredLanguage: z.string().optional(),
  brandName: z.string().optional(),
  productName: z.string().optional(),
  paymentMode: z.enum(['COD', 'PREPAID']).optional(),
  codAmount: z.number().nonnegative().optional(),
  shippingAddress: z.string().min(5),
  city: z.string().min(2),
  state: z.string().optional(),
  pincode: z.string().min(4),
  courierPartner: z.string().optional(),
  reason: z.string().min(2),
  notes: z.string().optional(),
  hubName: z.string().optional(),
  riderName: z.string().optional(),
  autoTriggerAi: z.boolean().optional(),
  isDemo: z.boolean().optional(),
});

// POST /api/ndr/webhook
router.post('/webhook', async (req, res, next) => {
  try {
    const parsed = webhookSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid NDR webhook payload.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const result = ingestNdrWebhook(parsed.data);

    let aiTrigger: Awaited<ReturnType<typeof triggerAgentForOrder>> | null = null;
    if (!result.duplicate && parsed.data.autoTriggerAi) {
      try {
        aiTrigger = await triggerAgentForOrder(result.orderId, { actor: 'auto_webhook_agent' });
      } catch {
        // Keep webhook accepted even if auto-AI step fails
      }
    }

    res.status(result.duplicate ? 200 : 201).json({
      ...result,
      aiTriggered: Boolean(aiTrigger),
      aiSummary: aiTrigger
        ? { provider: aiTrigger.provider, language: aiTrigger.language, stage: aiTrigger.stage }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/ndr
router.get('/', (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const reason = String(req.query.reason || '').trim();
  const status = String(req.query.status || '').trim();
  const language = String(req.query.language || '').trim();

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (reason && reason !== 'all') {
    clauses.push('n.reason = ?');
    params.push(reason);
  }
  if (status && status !== 'all') {
    clauses.push('n.status = ?');
    params.push(status);
  }
  if (language && language !== 'all') {
    clauses.push('n.detected_language = ?');
    params.push(language);
  }
  if (search) {
    clauses.push(
      '(LOWER(n.order_id) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(c.phone) LIKE ? OR LOWER(o.awb_number) LIKE ? OR LOWER(o.brand_name) LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const cases = all(
    `SELECT
      n.*,
      o.awb_number,
      o.brand_name,
      o.product_name,
      o.cod_amount,
      o.payment_mode,
      o.shipping_address,
      o.city,
      o.state,
      o.pincode,
      o.courier_partner,
      o.tms_status,
      o.scheduled_date,
      o.attempt_count,
      c.name AS customer_name,
      c.phone AS customer_phone,
      c.email AS customer_email,
      c.preferred_language,
      (SELECT COUNT(*) FROM messages m WHERE m.order_id = n.order_id) AS message_count
     FROM ndr_cases n
     JOIN orders o ON o.id = n.order_id
     JOIN customers c ON c.id = n.customer_id
     ${where}
     ORDER BY n.updated_at DESC`,
    params
  );

  res.json({ cases, total: cases.length });
});

// GET /api/ndr/:id (accepts either ndrCase.id or order_id)
router.get('/:id', (req, res) => {
  const id = req.params.id;
  const item = get(
    `SELECT
      n.*,
      o.awb_number,
      o.brand_name,
      o.product_name,
      o.cod_amount,
      o.payment_mode,
      o.shipping_address,
      o.city,
      o.state,
      o.pincode,
      o.courier_partner,
      o.tms_status,
      o.scheduled_date,
      o.attempt_count,
      c.name AS customer_name,
      c.phone AS customer_phone,
      c.email AS customer_email,
      c.preferred_language
     FROM ndr_cases n
     JOIN orders o ON o.id = n.order_id
     JOIN customers c ON c.id = n.customer_id
     WHERE n.id = ? OR n.order_id = ?`,
    [id, id]
  );

  if (!item) {
    res.status(404).json({ error: `NDR case ${id} not found.` });
    return;
  }

  const orderId = String((item as Record<string, unknown>).order_id);
  const attempts = all('SELECT * FROM delivery_attempts WHERE order_id = ? ORDER BY attempt_number DESC', [orderId]);
  const actions = all('SELECT * FROM agent_actions WHERE order_id = ? ORDER BY created_at DESC', [orderId]);
  const messages = all('SELECT * FROM messages WHERE order_id = ? ORDER BY created_at ASC', [orderId]);
  const auditLogs = all('SELECT * FROM audit_logs WHERE order_id = ? ORDER BY created_at DESC LIMIT 40', [orderId]);

  res.json({
    case: item,
    deliveryAttempts: attempts,
    agentActions: actions,
    messages,
    auditLogs,
  });
});

// POST /api/ndr/:id/retry
router.post('/:id/retry', async (req, res, next) => {
  try {
    const id = req.params.id;
    const row = get<{ order_id: string }>('SELECT order_id FROM ndr_cases WHERE id = ? OR order_id = ?', [id, id]);
    if (!row) {
      res.status(404).json({ error: `NDR case ${id} not found.` });
      return;
    }
    const languageOverride = ['en', 'hi', 'mr'].includes(String(req.body?.language))
      ? (String(req.body.language) as 'en' | 'hi' | 'mr')
      : undefined;

    const result = await triggerAgentForOrder(row.order_id, {
      languageOverride,
      actor: req.user?.email || 'operator_manual_retry',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/ndr/:id/status
const statusSchema = z.object({
  status: z.enum([
    'pending',
    'ai_active',
    'awaiting_customer',
    'awaiting_confirmation',
    'recovered',
    'cancelled',
    'escalated',
    'rto_initiated',
  ]),
  note: z.string().optional(),
});

router.patch('/:id/status', (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status payload.' });
    return;
  }
  const id = req.params.id;
  const row = get<{ id: string; order_id: string; status: NdrStatus }>(
    'SELECT id, order_id, status FROM ndr_cases WHERE id = ? OR order_id = ?',
    [id, id]
  );
  if (!row) {
    res.status(404).json({ error: `NDR case ${id} not found.` });
    return;
  }

  const ts = nowIso();
  const recoveredAt = parsed.data.status === 'recovered' ? ts : null;
  run(
    `UPDATE ndr_cases SET status = ?, recovered_at = COALESCE(?, recovered_at), updated_at = ? WHERE id = ?`,
    [parsed.data.status, recoveredAt, ts, row.id]
  );

  // Sync appropriate TMS status for operator overrides
  if (parsed.data.status === 'recovered') {
    run(`UPDATE orders SET tms_status = 'RESCHEDULED', updated_at = ? WHERE id = ?`, [ts, row.order_id]);
  } else if (parsed.data.status === 'rto_initiated') {
    run(`UPDATE orders SET tms_status = 'RTO_INITIATED', updated_at = ? WHERE id = ?`, [ts, row.order_id]);
  } else if (parsed.data.status === 'cancelled') {
    run(`UPDATE orders SET tms_status = 'CANCELLED', updated_at = ? WHERE id = ?`, [ts, row.order_id]);
  }

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: row.id,
    orderId: row.order_id,
    actor: req.user?.email || 'operator',
    action: 'STATUS_UPDATED_MANUALLY',
    details: { previousStatus: row.status, newStatus: parsed.data.status, note: parsed.data.note || null },
  });

  res.json({ success: true, caseId: row.id, orderId: row.order_id, status: parsed.data.status });
});

// POST /api/ndr/:id/escalate
router.post('/:id/escalate', (req, res) => {
  const id = req.params.id;
  const row = get<{ order_id: string }>('SELECT order_id FROM ndr_cases WHERE id = ? OR order_id = ?', [id, id]);
  if (!row) {
    res.status(404).json({ error: `NDR case ${id} not found.` });
    return;
  }
  const reason = String(req.body?.reason || 'Escalated manually by operator from console.');
  const result = escalate_to_human(row.order_id, reason, 'operator');
  res.json(result);
});

// POST /api/ndr/import (CSV or JSON pilot pack importer)
router.post('/import', (req, res) => {
  const { format, content, rows } = req.body as {
    format?: 'csv' | 'json';
    content?: string;
    rows?: Array<Record<string, unknown>>;
  };

  let parsedRows: Array<Record<string, unknown>> = [];
  try {
    if (Array.isArray(rows)) {
      parsedRows = rows;
    } else if (typeof content === 'string' && content.trim()) {
      if (format === 'json' || content.trim().startsWith('[') || content.trim().startsWith('{')) {
        const json = JSON.parse(content);
        parsedRows = Array.isArray(json) ? json : [json];
      } else {
        parsedRows = parseCsv(content);
      }
    } else {
      res.status(400).json({ error: 'Provide either a CSV/JSON `content` string or a `rows` array.' });
      return;
    }
  } catch (err) {
    res.status(400).json({
      error: `Could not parse pilot dataset: ${err instanceof Error ? err.message : 'invalid format'}`,
    });
    return;
  }

  if (parsedRows.length === 0) {
    res.status(400).json({ error: 'Dataset contains no data rows to import.' });
    return;
  }
  if (parsedRows.length > 500) {
    res.status(400).json({ error: 'Maximum 500 rows per import batch in demo mode.' });
    return;
  }

  const summary = importPilotDataset(parsedRows);
  res.status(201).json(summary);
});

// GET /api/ndr/webhooks/recent
router.get('/webhooks/recent', (_req, res) => {
  const events = all('SELECT * FROM webhook_events ORDER BY created_at DESC LIMIT 30');
  res.json({ events });
});

export default router;
