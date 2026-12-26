import type { Actor } from '@looma/shared';
import { getCacheRedis } from './client.js';

const SESSION_CACHE_TTL_SEC = 60;

function cacheKey(tokenHash: string): string {
  return `looma:session:${tokenHash}`;
}

export async function readSessionCache(tokenHash: string): Promise<Actor | null> {
  const redis = getCacheRedis();
  if (!redis) return null;
  try {
    const raw = await redis.get(cacheKey(tokenHash));
    if (!raw) return null;
    return JSON.parse(raw) as Actor;
  } catch {
    return null;
  }
}

export async function writeSessionCache(
  tokenHash: string,
  actor: Actor,
  ttlSec = SESSION_CACHE_TTL_SEC,
): Promise<void> {
  const redis = getCacheRedis();
  if (!redis) return;
  try {
    await redis.set(cacheKey(tokenHash), JSON.stringify(actor), 'EX', Math.max(1, ttlSec));
  } catch {
    // Cache is an optimization; MySQL remains the source of truth.
  }
}

export async function deleteSessionCache(tokenHash: string): Promise<void> {
  const redis = getCacheRedis();
  if (!redis) return;
  try {
    await redis.del(cacheKey(tokenHash));
  } catch {
    // Ignore cache delete failures; revoked sessions still fail DB checks after TTL.
  }
}
