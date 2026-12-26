import crypto from 'crypto';
import { nowIso, run } from '../db/index.js';

export function writeAuditLog(params: {
  entityType: 'order' | 'ndr_case' | 'conversation' | 'integration' | 'settings' | 'webhook' | 'import';
  entityId: string;
  orderId?: string | null;
  actor: string;
  action: string;
  details?: Record<string, unknown>;
}): void {
  run(
    `INSERT INTO audit_logs (id, entity_type, entity_id, order_id, actor, action, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `aud-${crypto.randomUUID().slice(0, 10)}`,
      params.entityType,
      params.entityId,
      params.orderId ?? null,
      params.actor,
      params.action,
      params.details ? JSON.stringify(params.details) : null,
      nowIso(),
    ]
  );
}
