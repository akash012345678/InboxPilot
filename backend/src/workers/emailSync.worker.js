import { Worker } from 'bullmq';
import env from '../config/env.js';
import { createRedisConnection } from '../queues/connection.js';
import { EMAIL_SYNC_QUEUE_NAME } from '../queues/emailSync.queue.js';
import { executeEmailSyncJob } from '../services/automation.service.js';

/**
 * Create and start the BullMQ worker for email synchronization jobs.
 */
export function createEmailSyncWorker(concurrency = env.workerConcurrency) {
  const connection = createRedisConnection('worker:email-sync');

  const worker = new Worker(EMAIL_SYNC_QUEUE_NAME, executeEmailSyncJob, {
    connection,
    concurrency,
  });

  worker.on('completed', (job) => {
    console.log(`[EmailSyncWorker] Job ${job.id} (${job.name}) completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(
      `[EmailSyncWorker] Job ${job?.id || 'unknown'} failed (attempt ${job?.attemptsMade || 0}):`,
      err?.message || err
    );
  });

  worker.on('error', (err) => {
    console.error('[EmailSyncWorker] Worker error:', err?.message || err);
  });

  return {
    worker,
    async close() {
      await worker.close();
      await connection.quit().catch(() => connection.disconnect());
    },
  };
}
