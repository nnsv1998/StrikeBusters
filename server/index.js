import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initDb } from './db.js';
import { setupWebSocket } from './ws.js';
import authRoutes from './routes/auth.js';
import teamRoutes from './routes/team.js';
import moneyRoutes from './routes/money.js';
import statsRoutes from './routes/stats.js';
import planningRoutes from './routes/planning.js';
import fieldRoutes from './routes/field.js';

export async function createApp({ dbPath, databaseUrl } = {}) {
  await initDb({ dbPath, databaseUrl });

  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'StrikeBusters Cricket Hub', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/team', teamRoutes);
  app.use('/api/money', moneyRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/planning', planningRoutes);
  app.use('/api/field', fieldRoutes);

  // Serve built frontend in production (or when dist/ exists)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  const server = http.createServer(app);
  setupWebSocket(server);
  return { app, server };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  createApp()
    .then(({ server }) => {
      server.listen(port, '0.0.0.0', () => {
        console.log(`StrikeBusters server listening on http://localhost:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
