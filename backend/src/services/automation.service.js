import mongoose from 'mongoose';
import { AutomationLog } from '../models/index.js';
import {
  syncGmailMessages,
  classifyPersistedEmail,
  createEmailSummary,
  createEmailReplyDraft,
} from './gmail.service.js';

/**
 * Persist an execution audit entry in AutomationLog with timing, status, and safe metadata.
 */
export async function recordAutomationLog({
  jobType,
  status,
  emailId = null,
  startedAt = new Date(),
  completedAt = new Date(),
  details = '',
  error = null,
  metadata = {},
}) {
  const startMs = startedAt instanceof Date ? startedAt.getTime() : new Date(startedAt).getTime();
  const endMs = completedAt instanceof Date ? completedAt.getTime() : new Date(completedAt).getTime();
  const durationMs = Math.max(endMs - startMs, 0);

  const validEmailId =
    emailId && mongoose.Types.ObjectId.isValid(emailId)
      ? new mongoose.Types.ObjectId(emailId)
      : null;

  return AutomationLog.create({
    action: jobType,
    status,
    emailId: validEmailId,
    details,
    executedAt: new Date(endMs),
    metadata: {
      ...metadata,
      startedAt: new Date(startMs).toISOString(),
      completedAt: new Date(endMs).toISOString(),
      durationMs,
      error: error ? String(error?.message || error) : null,
    },
  });
}

/**
 * Execute an email synchronization job and record its AutomationLog entry.
 */
export async function executeEmailSyncJob(job) {
  const startedAt = new Date();
  const { maxResults = 15, pageToken = '', unreadOnly = false, testMode = false } = job.data || {};

  try {
    let result;
    if (testMode) {
      result = { syncedCount: 0, newCount: 0, testMode: true };
    } else {
      result = await syncGmailMessages({ maxResults, pageToken, unreadOnly });
    }

    const completedAt = new Date();
    await recordAutomationLog({
      jobType: `worker:${job.name || 'email-sync'}`,
      status: 'success',
      startedAt,
      completedAt,
      details: testMode
        ? `Test sync job ${job.id} completed`
        : `Worker synced ${result.syncedCount} email(s) (${result.newCount} new)`,
      metadata: {
        jobId: job.id,
        attempt: job.attemptsMade + 1,
        ...result,
      },
    });

    return result;
  } catch (err) {
    const completedAt = new Date();
    await recordAutomationLog({
      jobType: `worker:${job.name || 'email-sync'}`,
      status: 'failed',
      startedAt,
      completedAt,
      details: `Worker sync job ${job.id} failed`,
      error: err,
      metadata: {
        jobId: job.id,
        attempt: job.attemptsMade + 1,
      },
    }).catch(() => {});
    throw err;
  }
}

/**
 * Execute an AI email processing job (classify, summarize, draft-reply, or test job).
 */
export async function executeEmailProcessingJob(job) {
  const startedAt = new Date();
  const { emailId = null, task = 'classify', tone = 'Professional', shouldFailOnce = false } =
    job.data || {};

  try {
    let result;

    if (task === 'test-ping') {
      result = { ok: true, echo: job.data?.echo || 'pong' };
    } else if (task === 'test-retry') {
      if (shouldFailOnce && job.attemptsMade === 0) {
        throw new Error('Simulated transient worker failure for retry verification');
      }
      result = { ok: true, recoveredOnAttempt: job.attemptsMade + 1 };
    } else if (task === 'classify') {
      result = await classifyPersistedEmail(emailId);
    } else if (task === 'summarize') {
      result = await createEmailSummary(emailId);
    } else if (task === 'draft-reply') {
      result = await createEmailReplyDraft(emailId, tone);
    } else {
      throw new Error(`Unsupported email processing task: ${task}`);
    }

    const completedAt = new Date();
    await recordAutomationLog({
      jobType: `worker:${task}`,
      status: 'success',
      emailId,
      startedAt,
      completedAt,
      details: `Worker completed "${task}" job ${job.id}`,
      metadata: {
        jobId: job.id,
        task,
        attempt: job.attemptsMade + 1,
      },
    });

    return result;
  } catch (err) {
    const completedAt = new Date();
    await recordAutomationLog({
      jobType: `worker:${task}`,
      status: 'failed',
      emailId,
      startedAt,
      completedAt,
      details: `Worker "${task}" job ${job.id} failed on attempt ${job.attemptsMade + 1}`,
      error: err,
      metadata: {
        jobId: job.id,
        task,
        attempt: job.attemptsMade + 1,
      },
    }).catch(() => {});
    throw err;
  }
}
