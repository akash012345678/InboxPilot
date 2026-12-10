import { Worker } from 'bullmq';
import env from '../config/env.js';
import { createRedisConnection } from '../queues/connection.js';
import { EMAIL_PROCESSING_QUEUE_NAME } from '../queues/emailProcessing.queue.js';
import { executeEmailProcessingJob } from '../services/automation.service.js';

/**
 * Create and start the BullMQ worker for AI email processing jobs.
 */
export function createEmailProcessingWorker(concurrency = env.workerConcurrency) {
  const connection = createRedisConnection('worker:email-processing');

  const worker = new Worker(EMAIL_PROCESSING_QUEUE_NAME, executeEmailProcessingJob, {
    connection,
    concurrency,
  });

  worker.on('completed', (job) => {
    console.log(`[EmailProcessingWorker] Job ${job.id} (${job.name}) completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(
      `[EmailProcessingWorker] Job ${job?.id || 'unknown'} failed (attempt ${job?.attemptsMade || 0}):`,
      err?.message || err
    );
  });

  worker.on('error', (err) => {
    console.error('[EmailProcessingWorker] Worker error:', err?.message || err);
  });

  return {
    worker,
    async close() {
      await worker.close();
      await connection.quit().catch(() => connection.disconnect());
    },
  };
}
