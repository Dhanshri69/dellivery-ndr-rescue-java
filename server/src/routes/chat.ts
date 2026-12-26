import { Router } from 'express';
import { z } from 'zod';
import { all, get, nowIso, run } from '../db/index.js';
import { processCustomerMessage } from '../services/agentWorkflow.js';

const router = Router();

// GET /api/chat/conversations
router.get('/conversations', (_req, res) => {
  const conversations = all(
    `SELECT
       cv.*,
       o.brand_name,
       o.product_name,
       o.cod_amount,
       o.tms_status,
       o.scheduled_date,
       c.name AS customer_name,
       c.phone AS customer_phone,
       n.status AS ndr_status,
       n.reason AS ndr_reason,
       n.ai_stage,
       n.pending_action,
       (SELECT body FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
     FROM conversations cv
     JOIN orders o ON o.id = cv.order_id
     JOIN customers c ON c.id = cv.customer_id
     JOIN ndr_cases n ON n.id = cv.ndr_case_id
     ORDER BY COALESCE(cv.last_message_at, cv.updated_at) DESC`
  );
  res.json({ conversations });
});

// GET /api/chat/:orderId
router.get('/:orderId', (req, res) => {
  const orderId = req.params.orderId;
  const caseBundle = get(
    `SELECT
       n.*,
       o.awb_number,
       o.brand_name,
       o.product_name,
       o.cod_amount,
       o.shipping_address,
       o.city,
       o.state,
       o.pincode,
       o.tms_status,
       o.scheduled_date,
       o.courier_partner,
       c.name AS customer_name,
       c.phone AS customer_phone,
       c.preferred_language
     FROM ndr_cases n
     JOIN orders o ON o.id = n.order_id
     JOIN customers c ON c.id = n.customer_id
     WHERE n.order_id = ?`,
    [orderId]
  );

  if (!caseBundle) {
    res.status(404).json({ error: `Conversation for order ${orderId} not found.` });
    return;
  }

  const conversation = get('SELECT * FROM conversations WHERE order_id = ?', [orderId]);
  const messages = all('SELECT * FROM messages WHERE order_id = ? ORDER BY created_at ASC', [orderId]);
  const actions = all('SELECT * FROM agent_actions WHERE order_id = ? ORDER BY created_at DESC LIMIT 20', [orderId]);

  res.json({
    order: caseBundle,
    conversation,
    messages,
    actions,
  });
});

const messageSchema = z.object({
  orderId: z.string().min(2),
  message: z.string().min(1).max(2000),
  language: z.enum(['en', 'hi', 'mr']).optional(),
  explicitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  explicitAddress: z.string().min(10).max(500).optional(),
  explicitAction: z.enum(['confirm_cancel', 'reject_cancel', 'request_cancel', 'human_support', 'confirm_order']).optional(),
});

// POST /api/chat/message
router.post('/message', async (req, res, next) => {
  try {
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid chat message payload.',
      });
      return;
    }

    const result = await processCustomerMessage(parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/chat/:orderId/language
router.post('/:orderId/language', (req, res) => {
  const lang = String(req.body?.language || '');
  if (!['en', 'hi', 'mr'].includes(lang)) {
    res.status(400).json({ error: 'Language must be one of: en, hi, mr.' });
    return;
  }
  const orderId = req.params.orderId;
  const ts = nowIso();
  const ndr = get<{ id: string; customer_id: string }>('SELECT id, customer_id FROM ndr_cases WHERE order_id = ?', [orderId]);
  if (!ndr) {
    res.status(404).json({ error: `Order ${orderId} not found.` });
    return;
  }
  run('UPDATE ndr_cases SET detected_language = ?, updated_at = ? WHERE id = ?', [lang, ts, ndr.id]);
  run('UPDATE conversations SET language = ?, updated_at = ? WHERE order_id = ?', [lang, ts, orderId]);
  run('UPDATE customers SET preferred_language = ?, updated_at = ? WHERE id = ?', [lang, ts, ndr.customer_id]);
  res.json({ success: true, orderId, language: lang });
});

export default router;
