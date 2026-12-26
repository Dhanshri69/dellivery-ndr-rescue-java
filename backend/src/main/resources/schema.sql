-- ==============================================================================
-- Dellivery NDR Rescue — MySQL 8 Relational Schema (UTF8MB4 for EN / HI / MR)
-- Run manually in MySQL Workbench or via mysql CLI before starting production.
-- In dev profile, Hibernate ddl-auto=update keeps tables synchronized automatically.
-- ==============================================================================
CREATE DATABASE IF NOT EXISTS dellivery_ndr
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dellivery_ndr;

-- 1. Operator / Admin Users (BCrypt password hashes)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'OPERATOR',
  active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at VARCHAR(40),
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Customers
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  email VARCHAR(160),
  preferred_language VARCHAR(8) NOT NULL DEFAULT 'en',
  city VARCHAR(100) NOT NULL,
  pincode VARCHAR(16) NOT NULL,
  state VARCHAR(100) NOT NULL DEFAULT 'Maharashtra',
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_customers_phone (phone),
  INDEX idx_customers_lang (preferred_language)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Orders
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) PRIMARY KEY,
  awb_number VARCHAR(64) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  brand_name VARCHAR(160) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  payment_mode VARCHAR(16) NOT NULL DEFAULT 'COD',
  cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  shipping_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  pincode VARCHAR(16) NOT NULL,
  courier_partner VARCHAR(120) NOT NULL DEFAULT 'Dellivery Express',
  tms_status VARCHAR(32) NOT NULL DEFAULT 'NDR_OPEN',
  scheduled_date VARCHAR(16),
  attempt_count INT NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  INDEX idx_orders_customer (customer_id),
  INDEX idx_orders_tms_status (tms_status),
  INDEX idx_orders_is_demo (is_demo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. NDR Recovery Cases
CREATE TABLE IF NOT EXISTS ndr_cases (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  reason VARCHAR(64) NOT NULL,
  raw_reason VARCHAR(500) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  ai_stage VARCHAR(48) NOT NULL DEFAULT 'event_received',
  detected_language VARCHAR(8) NOT NULL DEFAULT 'en',
  last_intent VARCHAR(48),
  confidence DECIMAL(4,3) NOT NULL DEFAULT 0.000,
  recovery_action VARCHAR(64),
  recommendation TEXT,
  customer_last_reply TEXT,
  pending_action VARCHAR(64),
  pending_payload TEXT,
  escalation_reason TEXT,
  priority VARCHAR(16) NOT NULL DEFAULT 'medium',
  rto_cost_estimate DECIMAL(10,2) NOT NULL DEFAULT 175.00,
  recovered_at VARCHAR(40),
  is_demo TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_ndr_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ndr_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  INDEX idx_ndr_status (status),
  INDEX idx_ndr_reason (reason),
  INDEX idx_ndr_lang (detected_language),
  INDEX idx_ndr_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Conversations
CREATE TABLE IF NOT EXISTS conversations (
  id VARCHAR(64) PRIMARY KEY,
  ndr_case_id VARCHAR(64) NOT NULL UNIQUE,
  order_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  state VARCHAR(32) NOT NULL DEFAULT 'open',
  unread_count INT NOT NULL DEFAULT 0,
  last_message_at VARCHAR(40),
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_conv_ndr FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  INDEX idx_conv_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Chat Messages
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(64) PRIMARY KEY,
  conversation_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NOT NULL,
  sender VARCHAR(24) NOT NULL,
  body TEXT NOT NULL,
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  intent VARCHAR(48),
  metadata_json TEXT,
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_msg_conversation (conversation_id),
  INDEX idx_msg_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. AI Agent Tool Executions
CREATE TABLE IF NOT EXISTS agent_actions (
  id VARCHAR(64) PRIMARY KEY,
  ndr_case_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NOT NULL,
  tool_name VARCHAR(64) NOT NULL,
  input_json LONGTEXT NOT NULL,
  output_json LONGTEXT NOT NULL,
  status VARCHAR(16) NOT NULL,
  duration_ms INT NOT NULL DEFAULT 0,
  provider VARCHAR(32) NOT NULL DEFAULT 'fallback',
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_act_ndr FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  CONSTRAINT fk_act_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_act_order (order_id),
  INDEX idx_act_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Delivery Attempts History
CREATE TABLE IF NOT EXISTS delivery_attempts (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  attempt_number INT NOT NULL,
  attempted_at VARCHAR(40) NOT NULL,
  hub_name VARCHAR(160) NOT NULL,
  rider_name VARCHAR(160) NOT NULL,
  outcome VARCHAR(48) NOT NULL,
  reason VARCHAR(64),
  notes TEXT,
  CONSTRAINT fk_att_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_att_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64),
  actor VARCHAR(160) NOT NULL,
  action VARCHAR(96) NOT NULL,
  details_json LONGTEXT,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_audit_order (order_id),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Integrations Registry
CREATE TABLE IF NOT EXISTS integrations (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  type VARCHAR(48) NOT NULL,
  status VARCHAR(32) NOT NULL,
  endpoint_url VARCHAR(500),
  config_json TEXT NOT NULL,
  last_sync_at VARCHAR(40),
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Platform Settings
CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  value_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. TMS Webhooks (with Idempotency Key deduplication)
CREATE TABLE IF NOT EXISTS webhooks (
  id VARCHAR(64) PRIMARY KEY,
  idempotency_key VARCHAR(255) NOT NULL UNIQUE,
  event_type VARCHAR(64) NOT NULL,
  order_id VARCHAR(64),
  payload_json LONGTEXT NOT NULL,
  status VARCHAR(24) NOT NULL,
  response_json LONGTEXT,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_webhooks_order (order_id),
  INDEX idx_webhooks_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
