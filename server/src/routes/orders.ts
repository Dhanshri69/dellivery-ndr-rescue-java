import { Router } from 'express';
import { z } from 'zod';
import { all, get } from '../db/index.js';
import { updateTmsOrderStatus } from '../services/tmsService.js';
import { reschedule_delivery, update_delivery_address } from '../services/tools.js';
import type { TmsStatus } from '../types.js';

const router = Router();

router.get('/', (_req, res) => {
  const orders = all(
    `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.preferred_language,
            n.id AS ndr_case_id, n.status AS ndr_status, n.reason AS ndr_reason
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     LEFT JOIN ndr_cases n ON n.order_id = o.id
     ORDER BY o.updated_at DESC`
  );
  res.json({ orders, total: orders.length });
});

router.get('/:id', (req, res) => {
  const orderId = req.params.id;
  const order = get(
    `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.preferred_language
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     WHERE o.id = ? OR o.awb_number = ?`,
    [orderId, orderId]
  );
  if (!order) {
    res.status(404).json({ error: `Order ${orderId} not found.` });
    return;
  }
  const actualOrderId = String((order as Record<string, unknown>).id);
  const ndrCase = get('SELECT * FROM ndr_cases WHERE order_id = ?', [actualOrderId]);
  const deliveryAttempts = all('SELECT * FROM delivery_attempts WHERE order_id = ? ORDER BY attempt_number DESC', [actualOrderId]);
  const auditLogs = all('SELECT * FROM audit_logs WHERE order_id = ? ORDER BY created_at DESC LIMIT 30', [actualOrderId]);

  res.json({ order, ndrCase, deliveryAttempts, auditLogs });
});

const statusUpdateSchema = z.object({
  status: z.enum([
    'IN_TRANSIT',
    'NDR_OPEN',
    'OUT_FOR_DELIVERY',
    'RESCHEDULED',
    'ADDRESS_UPDATED',
    'DELIVERED',
    'CANCELLED',
    'RTO_INITIATED',
    'HOLD_FOR_OPERATOR',
  ]),
  note: z.string().optional(),
});

router.patch('/:id/status', (req, res, next) => {
  try {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid TMS status value.' });
      return;
    }
    const updated = updateTmsOrderStatus(
      req.params.id,
      parsed.data.status as TmsStatus,
      req.user?.email || 'tms_api',
      parsed.data.note ? { note: parsed.data.note } : undefined
    );
    res.json({ success: true, order: updated });
  } catch (err) {
    next(err);
  }
});

const rescheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
});

router.post('/:id/reschedule', (req, res) => {
  const parsed = rescheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid `date` in YYYY-MM-DD format.' });
    return;
  }
  const result = reschedule_delivery(req.params.id, parsed.data.date, 'tms_api');
  res.status(result.success ? 200 : 400).json(result);
});

const addressSchema = z.object({
  address: z.string().min(10, 'Address must be at least 10 characters long.'),
});

router.patch('/:id/address', (req, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
    return;
  }
  const result = update_delivery_address(req.params.id, parsed.data.address, 'tms_api');
  res.status(result.success ? 200 : 400).json(result);
});

export default router;
