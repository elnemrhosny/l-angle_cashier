import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { Service } from './server/service.ts';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'local-caisse-preview',
      configureServer(server) {
        const service = new Service(process.env.CAISSE_DB_PATH || resolve('.data/preview.sqlite'));
        server.httpServer?.once('close', () => service.close());
        server.middlewares.use('/api/rpc', async (req, res) => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (req.method !== 'POST' || req.headers['x-caisse-request'] !== '1') {
            res.statusCode = 403;
            res.end(JSON.stringify({ error: 'Requête refusée.' }));
            return;
          }
          if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) {
            res.statusCode = 403;
            res.end(JSON.stringify({ error: 'Origine refusée.' }));
            return;
          }
          let sid = req.headers.cookie?.match(/(?:^|;\s*)caisse_session=([a-f0-9-]{36})/)?.[1];
          if (!sid) {
            sid = randomUUID();
            res.setHeader('Set-Cookie', `caisse_session=${sid}; HttpOnly; SameSite=Strict; Path=/`);
          }
          try {
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 1_000_000) throw new Error('Requête trop volumineuse.');
            }
            const { method, payload } = JSON.parse(body);
            if (typeof method !== 'string') throw new Error('Action invalide.');
            const data = await service.call(method, payload, sid);
            res.end(JSON.stringify({ data }));
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: e instanceof Error ? e.message : 'Erreur locale.' }));
          }
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: { outDir: 'dist' },
});
