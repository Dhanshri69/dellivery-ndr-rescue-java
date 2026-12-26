import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { initDatabase } from './db/index.js';
import { seedDemoData } from './db/seed.js';
import { attachUser } from './middleware/auth.js';
import { getAiStatus } from './services/aiService.js';
import authRoutes from './routes/auth.js';
import ndrRoutes from './routes/ndr.js';
import orderRoutes from './routes/orders.js';
import agentRoutes from './routes/agent.js';
import chatRoutes from './routes/chat.js';
import analyticsRoutes from './routes/analytics.js';
import settingsRoutes from './routes/settings.js';
import demoRoutes from './routes/demo.js';

export async function createApp(dbPathOverride?: string) {
  await initDatabase(dbPathOverride);
  seedDemoData(false);

  const app = express();

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (
          config.corsOrigins.includes('*') ||
          config.corsOrigins.includes(origin) ||
          /^https:\/\/.*\.vercel\.app$/.test(origin) ||
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(attachUser);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'dellivery-ndr-rescue-api',
      timestamp: new Date().toISOString(),
      ai: getAiStatus(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/ndr', ndrRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/agent', agentRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/demo', demoRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({
      error: config.nodeEnv === 'production' ? 'Internal server error.' : err.message || 'Internal server error.',
    });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  createApp()
    .then((app) => {
      app.listen(config.port, () => {
        const ai = getAiStatus();
        console.log(`Dellivery NDR Rescue API listening on http://localhost:${config.port}`);
        console.log(`Database: ${config.databasePath}`);
        console.log(`AI Provider: ${ai.provider} (model: ${ai.model})`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
