import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const rawOrigins = process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173';

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: rawOrigins.split(',').map((s) => s.trim()).filter(Boolean),
  databasePath: process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.resolve(__dirname, '../data/dellivery.sqlite'),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim(),
  defaultRtoCostInr: Math.min(200, Math.max(150, Number(process.env.DEFAULT_RTO_COST_INR || 175))),
  authSecret: process.env.AUTH_SECRET || 'dellivery-ndr-local-dev-secret-change-in-prod',
  demoOperatorEmail: process.env.DEMO_OPERATOR_EMAIL || 'ops@dellivery.ai',
  demoOperatorPassword: process.env.DEMO_OPERATOR_PASSWORD || 'Rescue2026!',
  tmsWebhookSecret: process.env.TMS_WEBHOOK_SECRET || 'dellivery-tms-demo-secret',
};

export function hasGeminiKey(): boolean {
  return config.geminiApiKey.length > 10;
}
