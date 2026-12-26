import './load-env.js';
import { createApp } from './app.js';
import { closeDb } from './db/index.js';
import { startQueues, stopQueues } from './queue/index.js';
import { closeRedis, connectRedis } from './redis/client.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function start() {
  await connectRedis();
  await startQueues();

  const app = await createApp({
    enableFrontend: true,
    enableWebSocket: true,
    logger: false,
  });

  const shutdown = async () => {
    await app.close();
    await stopQueues();
    await closeRedis();
    await closeDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: PORT, host: HOST });
  console.log(`Looma server listening on http://${HOST}:${PORT}`);
}

start().catch((err) => {
  console.error('Failed to start Looma server:', err);
  process.exit(1);
});
