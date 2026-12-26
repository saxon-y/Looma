import { Queue } from 'bullmq';
import { getQueueRedis } from '../redis/client.js';
import type { MailJobData, SketchJobData, SketchJobResult } from './jobs.js';

const QUEUE_PREFIX = 'bull:looma';

let mailQueue: Queue<MailJobData> | null = null;
let sketchQueue: Queue<SketchJobData, SketchJobResult> | null = null;

function connection() {
  const redis = getQueueRedis();
  if (!redis) {
    throw new Error('Queue Redis connection is not ready');
  }
  return redis;
}

export function getMailQueue(): Queue<MailJobData> {
  if (!mailQueue) {
    mailQueue = new Queue<MailJobData>('mail', {
      connection: connection(),
      prefix: QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }
  return mailQueue;
}

export function getSketchQueue(): Queue<SketchJobData, SketchJobResult> {
  if (!sketchQueue) {
    sketchQueue = new Queue<SketchJobData, SketchJobResult>('sketch', {
      connection: connection(),
      prefix: QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 1500 },
        removeOnComplete: 200,
        removeOnFail: 500,
      },
    });
  }
  return sketchQueue;
}

export async function closeQueues(): Promise<void> {
  const closing = [mailQueue?.close(), sketchQueue?.close()];
  mailQueue = null;
  sketchQueue = null;
  await Promise.all(closing);
}
