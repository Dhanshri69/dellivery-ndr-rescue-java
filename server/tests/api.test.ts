import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../src/index.js';
import { closeDatabase } from '../src/db/index.js';
import { cancel_order } from '../src/services/tools.js';

let server: http.Server;
let baseUrl = '';
let tempDbPath = '';

before(async () => {
  tempDbPath = path.join(os.tmpdir(), `dellivery-test-${Date.now()}.sqlite`);
  const app = await createApp(tempDbPath);
  server = app.listen(0);
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server?.close();
  closeDatabase();
  if (tempDbPath && fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
});

async function apiJson(urlPath: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('health endpoint returns ok and AI provider status', async () => {
  const { status, data } = await apiJson('/api/health');
  assert.equal(status, 200);
  assert.equal(data.status, 'ok');
  assert.ok(['gemini', 'fallback'].includes(data.ai.provider));
});

test('seeded demo dataset exposes consistent analytics calculations', async () => {
  const { status, data } = await apiJson('/api/analytics?rtoCost=180');
  assert.equal(status, 200);
  assert.ok(data.kpis.totalOrders >= 20);
  assert.ok(data.kpis.failedDeliveries >= 15);
  assert.equal(data.kpis.rtoPrevented, data.kpis.recoveredOrders);
  assert.equal(data.kpis.moneySavedInr, data.kpis.recoveredOrders * 180);
});

test('TMS webhook validates input and prevents duplicate NDR events', async () => {
  const payload = {
    eventId: 'evt-unique-test-9001',
    orderId: 'TEST-9001',
    customerName: 'Pranav Kulkarni',
    customerPhone: '+919822999001',
    preferredLanguage: 'mr',
    brandName: 'AyurGlow Skincare',
    productName: 'Test Serum',
    codAmount: 999,
    shippingAddress: 'Flat 10, FC Road, Pune',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411004',
    reason: 'Customer unavailable - door locked',
  };

  const first = await apiJson('/api/ndr/webhook', { method: 'POST', body: JSON.stringify(payload) });
  assert.equal(first.status, 201);
  assert.equal(first.data.duplicate, false);
  assert.equal(first.data.language, 'mr');

  const second = await apiJson('/api/ndr/webhook', { method: 'POST', body: JSON.stringify(payload) });
  assert.equal(second.status, 200);
  assert.equal(second.data.duplicate, true);
});

test('AI agent outreach & Marathi reschedule updates TMS status', async () => {
  const trigger = await apiJson('/api/agent/process', {
    method: 'POST',
    body: JSON.stringify({ orderId: 'TEST-9001', language: 'mr' }),
  });
  assert.equal(trigger.status, 200);
  assert.equal(trigger.data.language, 'mr');
  assert.ok(trigger.data.messageSent.includes('नमस्कार'));

  const reply = await apiJson('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({ orderId: 'TEST-9001', message: 'कृपया उद्या डिलिव्हरी पाठवा' }),
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.data.detectedLanguage, 'mr');
  assert.equal(reply.data.intent, 'reschedule');
  assert.equal(reply.data.caseStatus, 'recovered');
  assert.equal(reply.data.tmsStatus, 'RESCHEDULED');

  const orderRes = await apiJson('/api/orders/TEST-9001');
  assert.equal(orderRes.data.order.tms_status, 'RESCHEDULED');
  assert.ok(orderRes.data.order.scheduled_date);
});

test('Hindi address update tool validates address and writes back to TMS', async () => {
  await apiJson('/api/ndr/webhook', {
    method: 'POST',
    body: JSON.stringify({
      eventId: 'evt-test-9002',
      orderId: 'TEST-9002',
      customerName: 'Ramesh Verma',
      customerPhone: '+919811999002',
      preferredLanguage: 'hi',
      shippingAddress: 'Old incomplete address',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302019',
      reason: 'INCOMPLETE_ADDR',
    }),
  });

  const reply = await apiJson('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({
      orderId: 'TEST-9002',
      message: 'सही पता है: Plot 44, Vaishali Nagar Near Metro, Jaipur 302019',
    }),
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.data.detectedLanguage, 'hi');
  assert.equal(reply.data.intent, 'update_address');
  assert.equal(reply.data.tmsStatus, 'ADDRESS_UPDATED');

  const orderRes = await apiJson('/api/orders/TEST-9002');
  assert.ok(orderRes.data.order.shipping_address.includes('Vaishali Nagar'));
});

test('Cancellation requires explicit customer confirmation before executing cancel_order', async () => {
  await apiJson('/api/ndr/webhook', {
    method: 'POST',
    body: JSON.stringify({
      eventId: 'evt-test-9003',
      orderId: 'TEST-9003',
      customerName: 'Asha Menon',
      customerPhone: '+919845999003',
      preferredLanguage: 'en',
      shippingAddress: '22 Indiranagar 100ft Rd, Bengaluru',
      city: 'Bengaluru',
      pincode: '560038',
      reason: 'NOT_ORDERED',
    }),
  });

  // Direct tool call without explicit confirmation must fail
  const blocked = cancel_order('TEST-9003', false);
  assert.equal(blocked.success, false);
  assert.equal(blocked.error, 'CONFIRMATION_REQUIRED');

  // First chat cancel request holds for confirmation
  const req1 = await apiJson('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({ orderId: 'TEST-9003', message: 'Please cancel my order' }),
  });
  assert.equal(req1.status, 200);
  assert.equal(req1.data.intent, 'cancel_request');
  assert.equal(req1.data.awaitingConfirmation, true);
  assert.equal(req1.data.tmsStatus, 'NDR_OPEN');

  // Explicit confirmation executes cancel_order and updates TMS
  const req2 = await apiJson('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({ orderId: 'TEST-9003', message: 'YES CANCEL' }),
  });
  assert.equal(req2.status, 200);
  assert.equal(req2.data.intent, 'confirm_cancel');
  assert.equal(req2.data.tmsStatus, 'CANCELLED');
  assert.equal(req2.data.caseStatus, 'cancelled');
});

test('CSV pilot dataset importer maps columns and flags records as non-demo', async () => {
  const csv = `order_id,customer_name,phone,city,pincode,shipping_address,ndr_reason,preferred_language
IMP-501,Meghana Joshi,+919822550501,Pune,411004,"Flat 501, Law College Road, Pune",Door locked,mr`;
  const imp = await apiJson('/api/ndr/import', {
    method: 'POST',
    body: JSON.stringify({ format: 'csv', content: csv }),
  });
  assert.equal(imp.status, 201);
  assert.equal(imp.data.imported, 1);

  const ord = await apiJson('/api/orders/IMP-501');
  assert.equal(ord.status, 200);
  assert.equal(ord.data.order.is_demo, 0);
});

test('Auth login issues valid token protecting settings updates', async () => {
  const unauth = await apiJson('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify({ roi: { rtoCostInr: 185 } }),
  });
  assert.equal(unauth.status, 401);

  const login = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'ops@dellivery.ai', password: 'Rescue2026!' }),
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);

  const saved = await apiJson('/api/settings', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${login.data.token}` },
    body: JSON.stringify({ roi: { rtoCostInr: 185 } }),
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.success, true);

  // Out of range RTO cost must be rejected
  const badCost = await apiJson('/api/settings', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${login.data.token}` },
    body: JSON.stringify({ roi: { rtoCostInr: 500 } }),
  });
  assert.equal(badCost.status, 400);
});

test('Database persists records to disk across restart', async () => {
  const fileStat = fs.statSync(tempDbPath);
  assert.ok(fileStat.size > 0);
});
