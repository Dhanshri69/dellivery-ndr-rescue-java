import { Router } from 'express';
import { seedDemoData } from '../db/seed.js';
import { ingestNdrWebhook } from '../services/tmsService.js';
import { triggerAgentForOrder } from '../services/agentWorkflow.js';
import { writeAuditLog } from '../services/audit.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// POST /api/demo/simulate-ndr - generates a fresh live NDR webhook event for evaluators
router.post('/simulate-ndr', async (req, res, next) => {
  try {
    const suffix = Math.floor(1100 + Math.random() * 8800);
    const templates = [
      {
        customerName: 'Tanvi Joshi',
        customerPhone: `+919820${suffix}`,
        preferredLanguage: 'mr',
        brandName: 'AyurGlow Skincare',
        productName: 'Rosehip Glow Oil (30ml)',
        codAmount: 1149,
        shippingAddress: 'Flat 301, Sahyadri Apt, Baner Road, Pune',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411045',
        reason: 'CNEE_NOT_HOME - Door locked during delivery window',
      },
      {
        customerName: 'Arvind Mishra',
        customerPhone: `+919811${suffix}`,
        preferredLanguage: 'hi',
        brandName: 'VedaFit Nutrition',
        productName: 'Ashwagandha Recovery Pack',
        codAmount: 1399,
        shippingAddress: 'House 29, Sector 14, Near Metro Station, Gurugram',
        city: 'Gurugram',
        state: 'Haryana',
        pincode: '122001',
        reason: 'INCOMPLETE_ADDR - Tower/landmark missing',
      },
      {
        customerName: 'Karthik Reddy',
        customerPhone: `+919848${suffix}`,
        preferredLanguage: 'en',
        brandName: 'Deccan Brew Co',
        productName: 'Artisan Espresso Roast (500g)',
        codAmount: 899,
        shippingAddress: 'Plot 54, Jubilee Hills Road 36, Hyderabad',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
        reason: 'PHONE_NOT_ANSWERED - 2 attempts unanswered',
      },
    ];
    const requestedLang = req.body?.language;
    const pickTemplate =
      templates.find((t) => t.preferredLanguage === requestedLang) ||
      templates[Math.floor(Math.random() * templates.length)];

    const orderId = `DLV-${suffix}`;
    const event = ingestNdrWebhook({
      eventId: `sim-${Date.now()}-${suffix}`,
      orderId,
      ...pickTemplate,
      isDemo: true,
    });

    let aiResult = null;
    if (req.body?.autoTriggerAi !== false) {
      aiResult = await triggerAgentForOrder(orderId, { actor: 'demo_simulator' });
    }

    res.status(201).json({
      success: true,
      event,
      aiResult,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/demo/reset
router.post('/reset', requireAuth, (req, res) => {
  const result = seedDemoData(true);
  writeAuditLog({
    entityType: 'settings',
    entityId: 'demo-reset',
    actor: req.user?.email || 'operator',
    action: 'DEMO_DATA_RESET',
    details: result,
  });
  res.json({ success: true, ...result });
});

export default router;
