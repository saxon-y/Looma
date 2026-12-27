import { Worker } from 'bullmq';
import { sendMail } from '../auth/mail.js';
import { getQueueRedis } from '../redis/client.js';
import {
  generateFlowchartFromText,
  recognizeSketchToFlowchart,
  SketchVisionError,
} from '../services/sketch-vision.js';
import type { MailJobData, SketchJobData, SketchJobResult } from './jobs.js';

const QUEUE_PREFIX = 'bull:looma';

let mailWorker: Worker<MailJobData> | null = null;
let sketchWorker: Worker<SketchJobData, SketchJobResult> | null = null;

export function startQueueWorkers(): void {
  const connection = getQueueRedis();
  if (!connection || mailWorker || sketchWorker) return;

  mailWorker = new Worker<MailJobData>(
    'mail',
    async (job) => {
      await sendMail(job.data);
    },
    {
      connection,
      prefix: QUEUE_PREFIX,
      concurrency: 5,
    },
  );

  sketchWorker = new Worker<SketchJobData, SketchJobResult>(
    'sketch',
    async (job) => {
      try {
        if (job.data.source === 'text') {
          return await generateFlowchartFromText({
            content: job.data.content ?? '',
            hint: job.data.hint,
            locale: job.data.locale,
          });
        }
        return await recognizeSketchToFlowchart({
          imageDataUrl: job.data.imageDataUrl ?? '',
          hint: job.data.hint,
          detailLevel: job.data.detailLevel,
          locale: job.data.locale,
        });
      } catch (err) {
        if (err instanceof SketchVisionError) {
          const wrapped = new Error(
            JSON.stringify({
              status: err.status,
              code: err.code,
              message: err.message,
            }),
          );
          wrapped.name = 'SketchVisionError';
          throw wrapped;
        }
        throw err;
      }
    },
    {
      connection,
      prefix: QUEUE_PREFIX,
      concurrency: 2,
    },
  );

  mailWorker.on('failed', (job, err) => {
    console.error('[queue:mail] job failed', job?.id, err.message);
  });
  sketchWorker.on('failed', (job, err) => {
    console.error('[queue:sketch] job failed', job?.id, err.message);
  });
}

export async function stopQueueWorkers(): Promise<void> {
  const closing = [mailWorker?.close(), sketchWorker?.close()];
  mailWorker = null;
  sketchWorker = null;
  await Promise.all(closing);
}

export function parseSketchJobError(reason: string | undefined): {
  code: string;
  message: string;
} {
  if (!reason) {
    return { code: 'AI_RECOGNITION_FAILED', message: '图片识别失败' };
  }
  try {
    const parsed = JSON.parse(reason) as { code?: string; message?: string };
    if (parsed.code && parsed.message) {
      return { code: parsed.code, message: parsed.message };
    }
  } catch {
    // fall through
  }
  return { code: 'AI_RECOGNITION_FAILED', message: reason };
}
