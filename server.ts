import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { expirePendingDeposits, initDatabase } from './server/db.ts';
import { registerApiRoutes } from './server/routes.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Serve foto.jpg whether placed in /public/foto.jpg or workspace root /foto.jpg
  app.get('/foto.jpg', (req, res, next) => {
    const publicPath = path.resolve(process.cwd(), 'public', 'foto.jpg');
    const rootPath = path.resolve(process.cwd(), 'foto.jpg');
    if (fs.existsSync(publicPath)) {
      return res.sendFile(publicPath);
    }
    if (fs.existsSync(rootPath)) {
      return res.sendFile(rootPath);
    }
    next();
  });

  registerApiRoutes(app);

  // Periodic expiration check every 15s
  setInterval(() => {
    try {
      expirePendingDeposits();
    } catch {
      // ignore transient error
    }
  }, 15000);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOKOHUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
