-- =====================================================================
-- Dellivery NDR Rescue — Reference Seed Script (Optional Manual Run)
-- NOTE: Spring Boot's DataInitializer automatically seeds all 22 DEMO
-- orders (18 NDR cases), settings, integrations, and the BCrypt-hashed
-- admin user (ops@dellivery.ai / Rescue2026!) idempotently on startup.
-- =====================================================================
INSERT IGNORE INTO settings (setting_key, value_json, updated_at) VALUES
('business', '{"companyName":"Dellivery Logistics","productName":"Dellivery NDR Rescue","partnerBrandsCount":2000,"supportEmail":"ops@dellivery.ai","supportPhone":"+91 22 4000 8800","timezone":"Asia/Kolkata"}', UTC_TIMESTAMP(3)),
('languages', '{"enabled":["en","hi","mr"],"defaultLanguage":"en","autoDetect":true}', UTC_TIMESTAMP(3)),
('roi', '{"rtoCostInr":175,"minRtoCostInr":150,"maxRtoCostInr":200,"currency":"INR"}', UTC_TIMESTAMP(3)),
('notifications', '{"escalationsEmail":true,"whatsappFailures":true,"webhookErrors":true,"dailyDigest":true}', UTC_TIMESTAMP(3));
