export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  city TEXT NOT NULL,
  pincode TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Maharashtra',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  awb_number TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  product_name TEXT NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'COD' CHECK (payment_mode IN ('COD', 'PREPAID')),
  cod_amount REAL NOT NULL DEFAULT 0,
  shipping_address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  courier_partner TEXT NOT NULL DEFAULT 'Dellivery Express',
  tms_status TEXT NOT NULL DEFAULT 'NDR_OPEN',
  scheduled_date TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ndr_cases (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN (
    'customer_unavailable',
    'wrong_address',
    'did_not_place_order',
    'refused_delivery',
    'customer_unreachable'
  )),
  raw_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'ai_active',
    'awaiting_customer',
    'awaiting_confirmation',
    'recovered',
    'cancelled',
    'escalated',
    'rto_initiated'
  )),
  ai_stage TEXT NOT NULL DEFAULT 'event_received',
  detected_language TEXT NOT NULL DEFAULT 'en' CHECK (detected_language IN ('en', 'hi', 'mr')),
  last_intent TEXT,
  confidence REAL NOT NULL DEFAULT 0.0,
  recovery_action TEXT,
  recommendation TEXT,
  customer_last_reply TEXT,
  pending_action TEXT,
  pending_payload TEXT,
  escalation_reason TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  rto_cost_estimate REAL NOT NULL DEFAULT 175,
  recovered_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  ndr_case_id TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'mr')),
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'awaiting_confirmation', 'resolved', 'escalated', 'closed')),
  unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('ai', 'customer', 'operator', 'system')),
  body TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  intent TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_actions (
  id TEXT PRIMARY KEY,
  ndr_case_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  input_json TEXT NOT NULL,
  output_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'fallback',
  created_at TEXT NOT NULL,
  FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  attempt_number INTEGER NOT NULL,
  attempted_at TEXT NOT NULL,
  hub_name TEXT NOT NULL,
  rider_name TEXT NOT NULL,
  outcome TEXT NOT NULL,
  reason TEXT,
  notes TEXT,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  order_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'simulated', 'disconnected', 'error')),
  endpoint_url TEXT,
  config_json TEXT NOT NULL DEFAULT '{}',
  last_sync_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  order_id TEXT,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processed', 'duplicate', 'failed')),
  response_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_tms_status ON orders(tms_status);
CREATE INDEX IF NOT EXISTS idx_ndr_cases_status ON ndr_cases(status);
CREATE INDEX IF NOT EXISTS idx_ndr_cases_reason ON ndr_cases(reason);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_agent_actions_order ON agent_actions(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_order ON audit_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_delivery_attempts_order ON delivery_attempts(order_id);
`;
