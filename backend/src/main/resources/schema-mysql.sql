-- =====================================================================
-- Dellivery NDR Rescue — MySQL 8 Relational Schema
-- Database: dellivery_ndr (UTF8MB4 for English / Hindi / Marathi)
-- =====================================================================
CREATE DATABASE IF NOT EXISTS dellivery_ndr
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dellivery_ndr;

-- 1. Users (Admin / Operator authentication with BCrypt passwords)
CREATE TABLE IF NOT EXISTS users (
  id              VARCHAR(64)  NOT NULL,
  email           VARCHAR(160) NOT NULL,
  password_hash   VARCHAR(255) NOT NULL,
  full_name       VARCHAR(160) NOT NULL,
  role            VARCHAR(32)  NOT NULL DEFAULT 'OPERATOR',
  active          TINYINT(1)   NOT NULL DEFAULT 1,
  created_at      DATETIME(3)  NOT NULL,
  updated_at      DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Customers
CREATE TABLE IF NOT EXISTS customers (
  id                 VARCHAR(64)  NOT NULL,
  name               VARCHAR(160) NOT NULL,
  phone              VARCHAR(32)  NOT NULL,
  email              VARCHAR(160) NULL,
  preferred_language VARCHAR(8)   NOT NULL DEFAULT 'en',
  city               VARCHAR(100) NOT NULL,
  pincode            VARCHAR(20)  NOT NULL,
  state              VARCHAR(100) NOT NULL DEFAULT 'Maharashtra',
  created_at         DATETIME(3)  NOT NULL,
  updated_at         DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY idx_customers_phone (phone),
  CONSTRAINT chk_customers_lang CHECK (preferred_language IN ('en', 'hi', 'mr'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Orders (TMS Master Record)
CREATE TABLE IF NOT EXISTS orders (
  id               VARCHAR(64)    NOT NULL,
  awb_number       VARCHAR(64)    NOT NULL,
  customer_id      VARCHAR(64)    NOT NULL,
  brand_name       VARCHAR(160)   NOT NULL,
  product_name     VARCHAR(255)   NOT NULL,
  payment_mode     VARCHAR(16)    NOT NULL DEFAULT 'COD',
  cod_amount       DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  shipping_address TEXT           NOT NULL,
  city             VARCHAR(100)   NOT NULL,
  state            VARCHAR(100)   NOT NULL,
  pincode          VARCHAR(20)    NOT NULL,
  courier_partner  VARCHAR(120)   NOT NULL DEFAULT 'Dellivery Express',
  tms_status       VARCHAR(32)    NOT NULL DEFAULT 'NDR_OPEN',
  scheduled_date   VARCHAR(16)    NULL,
  attempt_count    INT            NOT NULL DEFAULT 1,
  is_demo          TINYINT(1)     NOT NULL DEFAULT 1,
  created_at       DATETIME(3)    NOT NULL,
  updated_at       DATETIME(3)    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_orders_awb (awb_number),
  KEY idx_orders_customer (customer_id),
  KEY idx_orders_tms_status (tms_status),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT chk_orders_payment CHECK (payment_mode IN ('COD', 'PREPAID'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. NDR Cases
CREATE TABLE IF NOT EXISTS ndr_cases (
  id                  VARCHAR(64)    NOT NULL,
  order_id            VARCHAR(64)    NOT NULL,
  customer_id         VARCHAR(64)    NOT NULL,
  reason              VARCHAR(40)    NOT NULL,
  raw_reason          VARCHAR(255)   NOT NULL,
  status              VARCHAR(32)    NOT NULL DEFAULT 'pending',
  ai_stage            VARCHAR(40)    NOT NULL DEFAULT 'event_received',
  detected_language   VARCHAR(8)     NOT NULL DEFAULT 'en',
  last_intent         VARCHAR(40)    NULL,
  confidence          DOUBLE         NOT NULL DEFAULT 0.0,
  recovery_action     VARCHAR(64)    NULL,
  recommendation      TEXT           NULL,
  customer_last_reply TEXT           NULL,
  pending_action      VARCHAR(64)    NULL,
  pending_payload     TEXT           NULL,
  escalation_reason   TEXT           NULL,
  priority            VARCHAR(16)    NOT NULL DEFAULT 'medium',
  rto_cost_estimate   DECIMAL(10, 2) NOT NULL DEFAULT 175.00,
  recovered_at        DATETIME(3)    NULL,
  is_demo             TINYINT(1)     NOT NULL DEFAULT 1,
  created_at          DATETIME(3)    NOT NULL,
  updated_at          DATETIME(3)    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ndr_order (order_id),
  KEY idx_ndr_cases_status (status),
  KEY idx_ndr_cases_reason (reason),
  KEY idx_ndr_cases_lang (detected_language),
  CONSTRAINT fk_ndr_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ndr_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Conversations
CREATE TABLE IF NOT EXISTS conversations (
  id              VARCHAR(64) NOT NULL,
  ndr_case_id     VARCHAR(64) NOT NULL,
  order_id        VARCHAR(64) NOT NULL,
  customer_id     VARCHAR(64) NOT NULL,
  language        VARCHAR(8)  NOT NULL DEFAULT 'en',
  state           VARCHAR(32) NOT NULL DEFAULT 'open',
  unread_count    INT         NOT NULL DEFAULT 0,
  last_message_at DATETIME(3) NULL,
  created_at      DATETIME(3) NOT NULL,
  updated_at      DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_conv_ndr (ndr_case_id),
  KEY idx_conv_order (order_id),
  CONSTRAINT fk_conv_ndr FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Messages
CREATE TABLE IF NOT EXISTS messages (
  id              VARCHAR(64) NOT NULL,
  conversation_id VARCHAR(64) NOT NULL,
  order_id        VARCHAR(64) NOT NULL,
  sender          VARCHAR(24) NOT NULL,
  body            TEXT        NOT NULL,
  language        VARCHAR(8)  NOT NULL DEFAULT 'en',
  intent          VARCHAR(40) NULL,
  metadata_json   TEXT        NULL,
  created_at      DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_messages_conversation (conversation_id),
  KEY idx_messages_order (order_id),
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Agent Actions (Complete AI Tool Execution Logs)
CREATE TABLE IF NOT EXISTS agent_actions (
  id          VARCHAR(64) NOT NULL,
  ndr_case_id VARCHAR(64) NOT NULL,
  order_id    VARCHAR(64) NOT NULL,
  tool_name   VARCHAR(64) NOT NULL,
  input_json  TEXT        NOT NULL,
  output_json TEXT        NOT NULL,
  status      VARCHAR(16) NOT NULL,
  duration_ms BIGINT      NOT NULL DEFAULT 0,
  provider    VARCHAR(32) NOT NULL DEFAULT 'fallback',
  created_at  DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_agent_actions_order (order_id),
  KEY idx_agent_actions_case (ndr_case_id),
  CONSTRAINT fk_act_ndr FOREIGN KEY (ndr_case_id) REFERENCES ndr_cases(id) ON DELETE CASCADE,
  CONSTRAINT fk_act_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Delivery Attempts
CREATE TABLE IF NOT EXISTS delivery_attempts (
  id             VARCHAR(64)  NOT NULL,
  order_id       VARCHAR(64)  NOT NULL,
  attempt_number INT          NOT NULL,
  attempted_at   DATETIME(3)  NOT NULL,
  hub_name       VARCHAR(160) NOT NULL,
  rider_name     VARCHAR(160) NOT NULL,
  outcome        VARCHAR(40)  NOT NULL,
  reason         VARCHAR(64)  NULL,
  notes          TEXT         NULL,
  PRIMARY KEY (id),
  KEY idx_delivery_attempts_order (order_id),
  CONSTRAINT fk_att_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id           VARCHAR(64)  NOT NULL,
  entity_type  VARCHAR(40)  NOT NULL,
  entity_id    VARCHAR(64)  NOT NULL,
  order_id     VARCHAR(64)  NULL,
  actor        VARCHAR(160) NOT NULL,
  action       VARCHAR(80)  NOT NULL,
  details_json TEXT         NULL,
  created_at   DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_logs_order (order_id),
  KEY idx_audit_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Integrations
CREATE TABLE IF NOT EXISTS integrations (
  id           VARCHAR(64)  NOT NULL,
  name         VARCHAR(160) NOT NULL,
  type         VARCHAR(40)  NOT NULL,
  status       VARCHAR(32)  NOT NULL,
  endpoint_url VARCHAR(255) NULL,
  config_json  TEXT         NOT NULL,
  last_sync_at DATETIME(3)  NULL,
  updated_at   DATETIME(3)  NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Settings (setting_key avoids MySQL reserved word KEY)
CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(64) NOT NULL,
  value_json  TEXT        NOT NULL,
  updated_at  DATETIME(3) NOT NULL,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Webhooks (Idempotency-protected TMS events)
CREATE TABLE IF NOT EXISTS webhooks (
  id              VARCHAR(64)  NOT NULL,
  idempotency_key VARCHAR(180) NOT NULL,
  event_type      VARCHAR(64)  NOT NULL,
  order_id        VARCHAR(64)  NULL,
  payload_json    TEXT         NOT NULL,
  status          VARCHAR(24)  NOT NULL,
  response_json   TEXT         NULL,
  created_at      DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_webhooks_idempotency (idempotency_key),
  KEY idx_webhooks_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
