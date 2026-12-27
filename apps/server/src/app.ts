import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import middie from '@fastify/middie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { WebSocketServer } from 'ws';
import { getHocuspocus } from './collab/hocuspocus.js';
import { checkDbHealth } from './db/index.js';
import { checkRedisHealth, getCacheRedis, isRedisConfigured } from './redis/client.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerAiRoutes } from './routes/ai.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerCommentRoutes } from './routes/comments.js';
import { registerDocumentRoutes } from './routes/documents.js';
import { registerOrganizationRoutes } from './routes/organizations.js';
import { registerVersionRoutes } from './routes/versions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '../../web');
const webDist = path.resolve(webRoot, 'dist');
const webPublic = path.resolve(webRoot, 'public');

export interface CreateAppOptions {
  enableFrontend?: boolean;
  enableWebSocket?: boolean;
  logger?: boolean;
}

export async function createApp(
  options: CreateAppOptions = {},
): Promise<FastifyInstance> {
  const {
    enableFrontend = true,
    enableWebSocket = true,
    logger = false,
  } = options;

  const app = Fastify({ logger, bodyLimit: 6 * 1024 * 1024 });

  await app.register(cookie);
  await app.register(cors, {
    origin: true,
    credentials: true,
  });
  const redis = getCacheRedis();
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    ...(redis ? { redis } : {}),
    allowList: (req) => {
      const url = req.url || '';
      return url === '/api/health' || url.startsWith('/api/health?');
    },
  });

  // Unauthenticated health probe for container readiness
  app.get('/api/health', async () => {
    const dbOk = await checkDbHealth();
    const redisOk = await checkRedisHealth();
    return {
      ok: true,
      db: dbOk ? 'connected' : 'degraded',
      redis: isRedisConfigured() ? (redisOk ? 'connected' : 'degraded') : 'disabled',
      ts: new Date().toISOString(),
    };
  });

  // Serve Manus route manifest cleanly as JSON
  app.get('/manus-routes.json', async (_req, reply) => {
    const manifestPath = path.join(webPublic, 'manus-routes.json');
    if (fs.existsSync(manifestPath)) {
      reply.type('application/json');
      return fs.readFileSync(manifestPath, 'utf8');
    }
    return {
      routes: [
        { path: '/', title: 'Looma' },
        { path: '/app', title: 'Looma 工作台' },
        { path: '/app/o/:orgId', title: 'Looma 企业空间' },
        { path: '/orgs/:orgId', title: 'Looma 企业' },
        { path: '/invites/:token', title: 'Looma 企业邀请' },
        { path: '/settings', title: 'Looma 设置' },
        { path: '/settings/:section', title: 'Looma 设置' },
        { path: '/docs', title: 'Looma Docs' },
        { path: '/canvas/:id', title: '流程图画布编辑' },
      ],
    };
  });

  await registerAuthRoutes(app);
  await registerAiRoutes(app);
  await registerSettingsRoutes(app);
  await registerDocumentRoutes(app);
  await registerOrganizationRoutes(app);
  await registerCommentRoutes(app);
  await registerVersionRoutes(app);

  // Attach Hocuspocus WebSocket server on /ws upgrade path
  if (enableWebSocket) {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
    const hocuspocus = getHocuspocus();

    app.server.on('upgrade', (request, socket, head) => {
      const url = request.url || '';
      if (url === '/ws' || url.startsWith('/ws?') || url.startsWith('/ws/')) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          hocuspocus.handleConnection(ws, request);
        });
      }
    });
  }

  // Frontend serving: Vite middleware in dev, @fastify/static in prod
  if (enableFrontend) {
    const isProd = process.env.NODE_ENV === 'production';

    if (!isProd && fs.existsSync(path.join(webRoot, 'index.html'))) {
      await app.register(middie);
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        root: webRoot,
        server: {
          middlewareMode: true,
          hmr: {
            server: app.server,
            path: '/__vite_hmr',
          },
          allowedHosts: true,
        },
        appType: 'spa',
      });

      app.use((req, res, next) => {
        const u = req.url || '';
        if (
          u.startsWith('/api/') ||
          u.startsWith('/ws') ||
          u === '/manus-routes.json'
        ) {
          next();
          return;
        }
        vite.middlewares(req, res, next);
      });

      app.addHook('onClose', async () => {
        await vite.close();
      });
    } else if (fs.existsSync(webDist)) {
      await app.register(fastifyStatic, {
        root: webDist,
        prefix: '/',
        wildcard: false,
        globIgnore: ['manus-routes.json'],
      });

      app.setNotFoundHandler((req, reply) => {
        if (req.url.startsWith('/api/')) {
          return reply.code(404).send({
            error: { code: 'NOT_FOUND', message: '接口不存在' },
          });
        }
        return reply.sendFile('index.html');
      });
    }
  }

  return app;
}
