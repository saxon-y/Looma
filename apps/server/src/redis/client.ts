import { Redis } from 'ioredis';

let cacheClient: Redis | null = null;
let queueClient: Redis | null = null;
let redisReady = false;

export function redisUrl(): string | null {
  const url = process.env.REDIS_URL?.trim();
  return url ? url : null;
}

export function isRedisConfigured(): boolean {
  return Boolean(redisUrl());
}

export function isQueueEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return false;
  return isRedisConfigured();
}

function createClient(forQueue: boolean): Redis {
  const url = redisUrl();
  if (!url) {
    throw new Error('REDIS_URL is not configured');
  }
  return new Redis(url, {
    maxRetriesPerRequest: forQueue ? null : 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });
}

export async function connectRedis(): Promise<void> {
  if (!isRedisConfigured() || cacheClient) return;
  cacheClient = createClient(false);
  queueClient = createClient(true);
  await Promise.all([cacheClient.connect(), queueClient.connect()]);
  redisReady = true;
}

export function getCacheRedis(): Redis | null {
  return cacheClient;
}

export function getQueueRedis(): Redis | null {
  return queueClient;
}

export async function checkRedisHealth(): Promise<boolean> {
  if (!isRedisConfigured()) return true;
  if (!cacheClient || !redisReady) return false;
  try {
    return (await cacheClient.ping()) === 'PONG';
  } catch {
    return false;
  }
}

export async function closeRedis(): Promise<void> {
  redisReady = false;
  const clients = [cacheClient, queueClient];
  cacheClient = null;
  queueClient = null;
  await Promise.all(
    clients.map(async (client) => {
      if (!client) return;
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }),
  );
}
