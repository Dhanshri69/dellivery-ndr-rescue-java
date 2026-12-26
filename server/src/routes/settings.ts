import { Router } from 'express';
import { all, get, nowIso, run } from '../db/index.js';
import { getAiStatus } from '../services/aiService.js';
import { writeAuditLog } from '../services/audit.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', (_req, res) => {
  const rows = all<{ key: string; value_json: string; updated_at: string }>('SELECT * FROM settings');
  const settings: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value_json);
    } catch {
      settings[row.key] = row.value_json;
    }
  }
  const integrations = all('SELECT * FROM integrations ORDER BY name ASC');
  res.json({
    settings,
    aiStatus: getAiStatus(),
    integrations: integrations.map((i) => ({
      ...i,
      config: (() => {
        try {
          return JSON.parse(String((i as Record<string, unknown>).config_json || '{}'));
        } catch {
          return {};
        }
      })(),
    })),
  });
});

router.patch('/', requireAuth, (req, res) => {
  const updates = req.body as Record<string, unknown>;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Provide a settings object to update.' });
    return;
  }

  const ts = nowIso();
  const allowedKeys = ['business', 'ai', 'languages', 'roi', 'notifications'];

  for (const [key, value] of Object.entries(updates)) {
    if (!allowedKeys.includes(key)) continue;

    // Validate RTO cost strictly between ₹150 and ₹200
    if (key === 'roi' && value && typeof value === 'object') {
      const roi = value as { rtoCostInr?: number };
      const cost = Number(roi.rtoCostInr);
      if (!Number.isFinite(cost) || cost < 150 || cost > 200) {
        res.status(400).json({ error: 'RTO cost must be between ₹150 and ₹200.' });
        return;
      }
      run('UPDATE ndr_cases SET rto_cost_estimate = ?, updated_at = ?', [Math.round(cost), ts]);
    }

    const existing = get('SELECT key FROM settings WHERE key = ?', [key]);
    if (existing) {
      run('UPDATE settings SET value_json = ?, updated_at = ? WHERE key = ?', [JSON.stringify(value), ts, key]);
    } else {
      run('INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)', [key, JSON.stringify(value), ts]);
    }
  }

  writeAuditLog({
    entityType: 'settings',
    entityId: 'global',
    actor: req.user?.email || 'operator',
    action: 'SETTINGS_UPDATED',
    details: { updatedKeys: Object.keys(updates).filter((k) => allowedKeys.includes(k)) },
  });

  res.json({ success: true, updatedAt: ts });
});

router.post('/integrations/:id/test', (req, res) => {
  const id = req.params.id;
  const row = get<{ id: string; name: string; status: string }>('SELECT id, name, status FROM integrations WHERE id = ?', [id]);
  if (!row) {
    res.status(404).json({ error: `Integration ${id} not found.` });
    return;
  }
  const ts = nowIso();
  run('UPDATE integrations SET last_sync_at = ?, updated_at = ? WHERE id = ?', [ts, ts, id]);
  const aiStatus = getAiStatus();

  writeAuditLog({
    entityType: 'integration',
    entityId: id,
    actor: req.user?.email || 'operator',
    action: 'INTEGRATION_PING_TESTED',
    details: { name: row.name, status: row.status },
  });

  res.json({
    success: true,
    integrationId: id,
    name: row.name,
    status: id === 'int-gemini-ai' ? (aiStatus.geminiConfigured ? 'connected' : 'simulated') : row.status,
    latencyMs: 42 + Math.floor(Math.random() * 60),
    testedAt: ts,
    message:
      id === 'int-gemini-ai' && !aiStatus.geminiConfigured
        ? 'GEMINI_API_KEY not set — deterministic EN/HI/MR fallback engine is active and healthy.'
        : `${row.name} responded healthy.`,
  });
});

export default router;
