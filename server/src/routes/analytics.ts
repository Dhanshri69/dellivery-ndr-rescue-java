import { Router } from 'express';
import { all, get } from '../db/index.js';
import { getConfiguredRtoCost } from '../services/tmsService.js';

const router = Router();

// GET /api/analytics
router.get('/', (req, res) => {
  const queryCost = Number(req.query.rtoCost);
  const rtoCost =
    Number.isFinite(queryCost) && queryCost >= 150 && queryCost <= 200
      ? Math.round(queryCost)
      : getConfiguredRtoCost();

  const totalOrdersRow = get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM orders');
  const totalNdrRow = get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM ndr_cases');
  const recoveredRow = get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ndr_cases WHERE status = 'recovered'`);
  const pendingRow = get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM ndr_cases WHERE status IN ('pending', 'ai_active', 'awaiting_customer', 'awaiting_confirmation')`
  );
  const escalatedRow = get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ndr_cases WHERE status = 'escalated'`);
  const cancelledRow = get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ndr_cases WHERE status = 'cancelled'`);
  const rtoInitiatedRow = get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ndr_cases WHERE status = 'rto_initiated'`);
  const codAtRiskRow = get<{ total: number }>(
    `SELECT COALESCE(SUM(o.cod_amount), 0) AS total
     FROM ndr_cases n JOIN orders o ON o.id = n.order_id
     WHERE n.status IN ('pending', 'ai_active', 'awaiting_customer', 'awaiting_confirmation', 'escalated')`
  );
  const codRecoveredRow = get<{ total: number }>(
    `SELECT COALESCE(SUM(o.cod_amount), 0) AS total
     FROM ndr_cases n JOIN orders o ON o.id = n.order_id
     WHERE n.status = 'recovered'`
  );
  const demoCountRow = get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM orders WHERE is_demo = 1');

  const totalOrders = Number(totalOrdersRow?.cnt || 0);
  const failedDeliveries = Number(totalNdrRow?.cnt || 0);
  const recoveredOrders = Number(recoveredRow?.cnt || 0);
  const pendingNdr = Number(pendingRow?.cnt || 0);
  const escalated = Number(escalatedRow?.cnt || 0);
  const cancelled = Number(cancelledRow?.cnt || 0);
  const rtoInitiated = Number(rtoInitiatedRow?.cnt || 0);

  const recoveryRate = failedDeliveries > 0 ? Number(((recoveredOrders / failedDeliveries) * 100).toFixed(1)) : 0;
  const rtoPrevented = recoveredOrders;
  const moneySavedInr = rtoPrevented * rtoCost;
  const potentialSavingsInr = (rtoPrevented + pendingNdr) * rtoCost;

  const byReason = all<{ reason: string; total: number; recovered: number; pending: number }>(
    `SELECT
       reason,
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'recovered' THEN 1 ELSE 0 END) AS recovered,
       SUM(CASE WHEN status IN ('pending', 'ai_active', 'awaiting_customer', 'awaiting_confirmation') THEN 1 ELSE 0 END) AS pending
     FROM ndr_cases
     GROUP BY reason
     ORDER BY total DESC`
  );

  const byLanguage = all<{ language: string; total: number; recovered: number }>(
    `SELECT
       detected_language AS language,
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'recovered' THEN 1 ELSE 0 END) AS recovered
     FROM ndr_cases
     GROUP BY detected_language
     ORDER BY total DESC`
  );

  const byBrand = all<{ brand: string; total: number; recovered: number; revenue_saved: number }>(
    `SELECT
       o.brand_name AS brand,
       COUNT(*) AS total,
       SUM(CASE WHEN n.status = 'recovered' THEN 1 ELSE 0 END) AS recovered,
       SUM(CASE WHEN n.status = 'recovered' THEN ? ELSE 0 END) AS revenue_saved
     FROM ndr_cases n
     JOIN orders o ON o.id = n.order_id
     GROUP BY o.brand_name
     ORDER BY total DESC`,
    [rtoCost]
  );

  // Daily trends across last 7 days
  const dailyRows = all<{ day: string; total: number; recovered: number; escalated: number; cancelled: number }>(
    `SELECT
       substr(created_at, 1, 10) AS day,
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'recovered' THEN 1 ELSE 0 END) AS recovered,
       SUM(CASE WHEN status = 'escalated' THEN 1 ELSE 0 END) AS escalated,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
     FROM ndr_cases
     GROUP BY substr(created_at, 1, 10)
     ORDER BY day ASC
     LIMIT 14`
  );

  const dailyTrends = dailyRows.map((d) => ({
    ...d,
    savingsInr: Number(d.recovered) * rtoCost,
  }));

  const recentActivity = all(
    `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 20`
  );

  res.json({
    kpis: {
      totalOrders,
      failedDeliveries,
      recoveredOrders,
      pendingNdr,
      escalated,
      cancelled,
      rtoInitiated,
      rtoPrevented,
      recoveryRate,
      rtoCostInr: rtoCost,
      moneySavedInr,
      potentialSavingsInr,
      codValueAtRisk: Number(codAtRiskRow?.total || 0),
      codValueRecovered: Number(codRecoveredRow?.total || 0),
      demoOrdersCount: Number(demoCountRow?.cnt || 0),
      formula: {
        recoveryRate: `${recoveredOrders} / ${failedDeliveries || 1} × 100 = ${recoveryRate}%`,
        moneySaved: `${rtoPrevented} prevented RTOs × ₹${rtoCost} = ₹${moneySavedInr.toLocaleString('en-IN')}`,
      },
    },
    byReason,
    byLanguage,
    byBrand,
    dailyTrends,
    recentActivity,
  });
});

// GET /api/analytics/audit-logs
router.get('/audit-logs', (req, res) => {
  const orderId = String(req.query.orderId || '').trim();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60)));
  const logs = orderId
    ? all('SELECT * FROM audit_logs WHERE order_id = ? ORDER BY created_at DESC LIMIT ?', [orderId, limit])
    : all('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?', [limit]);
  res.json({ logs });
});

export default router;
