import { Router } from 'express';
import { z } from 'zod';
import { all, get } from '../db/index.js';
import { triggerAgentForOrder } from '../services/agentWorkflow.js';
import { getAiStatus } from '../services/aiService.js';

const router = Router();

const processSchema = z.object({
  orderId: z.string().min(2),
  language: z.enum(['en', 'hi', 'mr']).optional(),
});

// POST /api/agent/process
router.post('/process', async (req, res, next) => {
  try {
    const parsed = processSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid `orderId`.' });
      return;
    }
    const result = await triggerAgentForOrder(parsed.data.orderId, {
      languageOverride: parsed.data.language,
      actor: req.user?.email || 'ai_console',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/agent/status
router.get('/status', (_req, res) => {
  res.json(getAiStatus());
});

// GET /api/agent/actions
router.get('/actions', (req, res) => {
  const orderId = String(req.query.orderId || '').trim();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60)));

  const actions = orderId
    ? all(
        `SELECT a.*, o.brand_name, c.name AS customer_name
         FROM agent_actions a
         JOIN orders o ON o.id = a.order_id
         JOIN customers c ON c.id = o.customer_id
         WHERE a.order_id = ?
         ORDER BY a.created_at DESC
         LIMIT ?`,
        [orderId, limit]
      )
    : all(
        `SELECT a.*, o.brand_name, c.name AS customer_name
         FROM agent_actions a
         JOIN orders o ON o.id = a.order_id
         JOIN customers c ON c.id = o.customer_id
         ORDER BY a.created_at DESC
         LIMIT ?`,
        [limit]
      );

  res.json({ actions });
});

// GET /api/agent/activity
router.get('/activity', (_req, res) => {
  const activeCases = all(
    `SELECT n.*, o.brand_name, o.product_name, o.cod_amount, o.tms_status, o.scheduled_date,
            o.shipping_address, o.city, o.pincode, c.name AS customer_name, c.phone AS customer_phone
     FROM ndr_cases n
     JOIN orders o ON o.id = n.order_id
     JOIN customers c ON c.id = n.customer_id
     ORDER BY n.updated_at DESC
     LIMIT 30`
  );
  const recentActions = all(
    `SELECT * FROM agent_actions ORDER BY created_at DESC LIMIT 30`
  );
  const totalTools = get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM agent_actions');

  res.json({
    ai: getAiStatus(),
    totalToolExecutions: Number(totalTools?.cnt || 0),
    cases: activeCases,
    recentActions,
  });
});

export default router;
