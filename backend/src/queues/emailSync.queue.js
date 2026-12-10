import { Queue } from 'bullmq';
import { createRedisConnection } from './connection.js';

export const EMAIL_SYNC_QUEUE_NAME = 'email-sync';

const DEFAULT_JOB_OPTIONS = {
  attempts: 4,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 200 },
};

let queueInstance = null;
let queueConnection = null;

/**
 * Lazily initialize and return the email-sync BullMQ queue.
 */
export function getEmailSyncQueue() {
  if (!queueInstance) {
    queueConnection = createRedisConnection('queue:email-sync');
    queueInstance = new Queue(EMAIL_SYNC_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    queueInstance.on('error', (err) => {
      console.error('EmailSyncQueue error:', err?.message || err);
    });
  }
  return queueInstance;
}

/**
 * Enqueue a Gmail synchronization job with deduplication via jobId.
 */
export async function enqueueEmailSyncJob(payload = {}, options = {}) {
  const queue = getEmailSyncQueue();
  const jobName = options.name || 'sync-inbox';
  const jobId = options.jobId || `email-sync:${payload.accountId || 'active'}:${Date.now()}`;

  return queue.add(jobName, payload, {
    ...DEFAULT_JOB_OPTIONS,
    ...options,
    jobId,
  });
}

/**
 * Close the email-sync queue and its Redis connection.
 */
export async function closeEmailSyncQueue() {
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => queueConnection.disconnect());
    queueConnection = null;
  }
}
