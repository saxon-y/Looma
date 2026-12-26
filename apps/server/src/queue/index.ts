import { isQueueEnabled } from '../redis/client.js';
import { sendMail } from '../auth/mail.js';
import { getMailQueue, getSketchQueue, closeQueues } from './queues.js';
import { startQueueWorkers, stopQueueWorkers } from './workers.js';
import type { MailJobData, SketchJobData, SketchJobStatus } from './jobs.js';
import { parseSketchJobError } from './workers.js';

export async function startQueues(): Promise<void> {
  if (!isQueueEnabled()) return;
  startQueueWorkers();
}

export async function stopQueues(): Promise<void> {
  await stopQueueWorkers();
  await closeQueues();
}

export async function enqueueMail(data: MailJobData): Promise<void> {
  if (!isQueueEnabled()) {
    await sendMail(data);
    return;
  }
  await getMailQueue().add('otp', data);
}

export async function enqueueSketchJob(data: SketchJobData): Promise<string> {
  const job = await getSketchQueue().add('recognize', data);
  if (!job.id) {
    throw new Error('Failed to enqueue sketch job');
  }
  return job.id;
}

export async function getSketchJobStatus(
  jobId: string,
  actorId: string,
): Promise<SketchJobStatus> {
  const job = await getSketchQueue().getJob(jobId);
  if (!job || job.data.actorId !== actorId) {
    return { jobId, status: 'missing' };
  }

  const state = await job.getState();
  if (state === 'completed') {
    return {
      jobId,
      status: 'completed',
      result: job.returnvalue,
    };
  }
  if (state === 'failed') {
    return {
      jobId,
      status: 'failed',
      error: parseSketchJobError(job.failedReason),
    };
  }
  if (state === 'active') {
    return { jobId, status: 'active' };
  }
  return { jobId, status: 'queued' };
}
