import { ingestNdrWebhook, type TmsWebhookInput } from './tmsService.js';
import { writeAuditLog } from './audit.js';
import { nowIso } from '../db/index.js';

export interface ImportSummary {
  totalRows: number;
  imported: number;
  duplicates: number;
  failed: number;
  detectedColumns: string[];
  errors: Array<{ row: number; error: string }>;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseCsv(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.replace(/^\uFEFF/, '').trim());
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = values[idx] ?? '';
    });
    rows.push(record);
  }
  return rows;
}

function pick(row: Record<string, unknown>, candidates: string[]): string | undefined {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(([k]) => k.toLowerCase().replace(/[\s_-]+/g, '') === cand.toLowerCase().replace(/[\s_-]+/g, ''));
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return undefined;
}

export function mapRowToWebhookInput(row: Record<string, unknown>, idx: number): TmsWebhookInput {
  const orderId = pick(row, ['order_id', 'orderid', 'order', 'id', 'shipment_id']) || `IMP-${Date.now().toString().slice(-4)}-${idx + 1}`;
  const customerName = pick(row, ['customer_name', 'customer', 'name', 'consignee', 'buyer_name']) || 'Customer';
  const customerPhone = pick(row, ['phone', 'customer_phone', 'mobile', 'contact', 'consignee_phone']) || `+919800000${String(idx).padStart(3, '0')}`;
  const city = pick(row, ['city', 'destination_city', 'town']) || 'Mumbai';
  const state = pick(row, ['state', 'destination_state']) || 'Maharashtra';
  const pincode = pick(row, ['pincode', 'pin', 'postal_code', 'zip']) || '400001';
  const shippingAddress =
    pick(row, ['shipping_address', 'address', 'delivery_address', 'full_address', 'street']) || `${city}, ${state} - ${pincode}`;
  const reason = pick(row, ['ndr_reason', 'reason', 'failure_reason', 'remark', 'status_reason', 'sub_status']) || 'customer_unavailable';
  const codRaw = pick(row, ['cod_amount', 'amount', 'order_value', 'price', 'total']) || '999';
  const codAmount = Number(String(codRaw).replace(/[^\d.]/g, '')) || 999;

  return {
    eventId: `import:${orderId}:${reason.slice(0, 24)}`,
    eventType: 'PILOT_DATASET_IMPORT',
    orderId,
    awbNumber: pick(row, ['awb', 'awb_number', 'tracking_id', 'waybill']),
    customerName,
    customerPhone,
    customerEmail: pick(row, ['email', 'customer_email']),
    preferredLanguage: pick(row, ['language', 'preferred_language', 'lang']),
    brandName: pick(row, ['brand', 'brand_name', 'merchant', 'seller']) || 'Pilot D2C Brand',
    productName: pick(row, ['product', 'product_name', 'item', 'sku_name']) || 'COD Order Item',
    paymentMode: (pick(row, ['payment_mode', 'payment_type', 'payment']) || 'COD').toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD',
    codAmount,
    shippingAddress,
    city,
    state,
    pincode,
    courierPartner: pick(row, ['courier', 'courier_partner', 'carrier']) || 'Dellivery Express',
    reason,
    notes: pick(row, ['notes', 'remarks', 'comments']),
    hubName: pick(row, ['hub', 'hub_name', 'dc_name']),
    riderName: pick(row, ['rider', 'rider_name', 'fe_name']),
    isDemo: false,
  };
}

export function importPilotDataset(rows: Array<Record<string, unknown>>): ImportSummary {
  const detectedColumns = rows.length > 0 ? Object.keys(rows[0]) : [];
  let imported = 0;
  let duplicates = 0;
  let failed = 0;
  const errors: Array<{ row: number; error: string }> = [];

  rows.forEach((row, idx) => {
    try {
      const payload = mapRowToWebhookInput(row, idx);
      const res = ingestNdrWebhook(payload);
      if (res.duplicate) duplicates += 1;
      else imported += 1;
    } catch (err) {
      failed += 1;
      errors.push({
        row: idx + 1,
        error: err instanceof Error ? err.message : 'Invalid row format',
      });
    }
  });

  writeAuditLog({
    entityType: 'import',
    entityId: `imp-${nowIso().slice(0, 19)}`,
    actor: 'operator',
    action: 'PILOT_DATASET_IMPORTED',
    details: { totalRows: rows.length, imported, duplicates, failed, detectedColumns },
  });

  return {
    totalRows: rows.length,
    imported,
    duplicates,
    failed,
    detectedColumns,
    errors,
  };
}
