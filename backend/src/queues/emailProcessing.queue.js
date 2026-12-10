import { Queue } from 'bullmq';
import { createRedisConnection } from './connection.js';

export const EMAIL_PROCESSING_QUEUE_NAME = 'email-processing';

const DEFAULT_JOB_OPTIONS = {
  attempts: 4,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: { count: 200 },
  removeOnFail: { count: 200 },
};

let queueInstance = null;
let queueConnection = null;

/**
 * Lazily initialize and return the email-processing BullMQ queue.
 */
export function getEmailProcessingQueue() {
  if (!queueInstance) {
    queueConnection = createRedisConnection('queue:email-processing');
    queueInstance = new Queue(EMAIL_PROCESSING_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    queueInstance.on('error', (err) => {
      console.error('EmailProcessingQueue error:', err?.message || err);
    });
  }
  return queueInstance;
}

/**
 * Enqueue an AI email processing job (classify, summarize, draft-reply, or test).
 * Uses a deterministic jobId per email + task when emailId is provided to prevent duplicate jobs.
 */
export async function enqueueEmailProcessingJob(payload = {}, options = {}) {
  const queue = getEmailProcessingQueue();
  const task = payload.task || 'classify';
  const jobName = options.name || `process:${task}`;
  const jobId =
    options.jobId ||
    (payload.emailId ? `email-proc:${payload.emailId}:${task}` : `email-proc:${task}:${Date.now()}`);

  return queue.add(jobName, payload, {
    ...DEFAULT_JOB_OPTIONS,
    ...options,
    jobId,
  });
}

/**
 * Close the email-processing queue and its Redis connection.
 */
export async function closeEmailProcessingQueue() {
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => queueConnection.disconnect());
    queueConnection = null;
  }
}
