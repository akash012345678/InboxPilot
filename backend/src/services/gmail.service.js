import mongoose from 'mongoose';
import { google } from 'googleapis';
import {
  getAuthenticatedGmailClient,
  getActiveAccountDisplayName,
  GMAIL_SEND_SCOPE,
} from './googleAuth.service.js';
import { classifyEmail, summarizeEmail, generateReply } from './gemini.service.js';
import {
  Email,
  EmailSummary,
  ReplyDraft,
  AutomationLog,
  EmailDecision,
  AgentAction,
} from '../models/index.js';
import env from '../config/env.js';
import {
  isValidUpcomingDate,
  normalizeAndDeduplicateFollowups,
} from '../utils/dateValidation.js';
import { resolveReplyRecipient } from '../utils/recipientResolver.js';
import { generateAndSaveDecision } from './decisionEngine.service.js';
import { proposeAndExecuteForDecision } from './actionExecution.service.js';

const LOG_DEDUP_WINDOW_MS = 30 * 1000;

/**
 * Create an AutomationLog entry while preventing accidental duplicate entries
 * for identical repeated API calls within a short window. Never deletes historical logs.
 */
async function recordAutomationLogOnce({
  action,
  status = 'success',
  emailId = null,
  details = '',
  metadata = {},
}) {
  const since = new Date(Date.now() - LOG_DEDUP_WINDOW_MS);
  const recentDuplicate = await AutomationLog.findOne({
    action,
    status,
    emailId: emailId || null,
    executedAt: { $gte: since },
  })
    .select('_id')
    .lean();

  if (recentDuplicate) {
    return null;
  }

  return AutomationLog.create({
    action,
    status,
    emailId: emailId || null,
    details,
    metadata,
    executedAt: new Date(),
  });
}

function isEmailAnalyzed(email) {
  const reason = (email?.classificationReason || '').trim();
  return Boolean(reason && reason !== 'Pending AI classification');
}

function getValidSummaryFollowups(summary, referenceDate = new Date()) {
  if (!summary) return [];
  if (Array.isArray(summary.followups) && summary.followups.length > 0) {
    return normalizeAndDeduplicateFollowups(
      summary.emailId?._id || summary.emailId || 'unknown',
      summary.followups,
      { onlyUpcoming: true, referenceDate }
    );
  }
  if (Array.isArray(summary.datesAndDeadlines) && summary.datesAndDeadlines.length > 0) {
    return normalizeAndDeduplicateFollowups(
      summary.emailId?._id || summary.emailId || 'unknown',
      summary.datesAndDeadlines.map((d) => ({
        date: String(d || '').trim(),
        dateType: 'event',
        eventType: 'event',
        eventTitle: (summary.requiredActions?.[0] || 'Scheduled event').trim(),
        action: (summary.requiredActions?.[0] || 'Review scheduled date').trim(),
        sourceContext: summary.summary || '',
      })),
      { onlyUpcoming: true, referenceDate }
    );
  }
  return [];
}

function buildActionRecommendation(email, summary) {
  if (!isEmailAnalyzed(email)) {
    return {
      actionType: 'pending_analysis',
      actionLabel: 'Pending Analysis',
      recommendedAction: 'Run AI classification to determine intent and required action',
    };
  }

  const validFollowups = getValidSummaryFollowups(summary);
  const requiredActions = summary?.requiredActions || [];
  const firstDeadline = validFollowups.find((f) => f.dateType === 'deadline');
  const firstEvent = validFollowups.find((f) =>
    ['interview', 'meeting', 'appointment', 'event'].includes(f.dateType)
  );

  if (email.requiresReply) {
    return {
      actionType: 'reply_required',
      actionLabel: 'Reply Required',
      recommendedAction:
        requiredActions[0] || `Draft and review a response to ${email.from}`,
    };
  }

  if (firstDeadline) {
    return {
      actionType: 'deadline_tracking',
      actionLabel: 'Deadline Tracking',
      recommendedAction: `${firstDeadline.action} (Due: ${firstDeadline.date})`,
    };
  }

  if (firstEvent) {
    return {
      actionType: 'event_tracking',
      actionLabel: 'Event Tracking',
      recommendedAction: `${firstEvent.action} (${firstEvent.date})`,
    };
  }

  if (requiredActions.length > 0) {
    return {
      actionType: 'information_review',
      actionLabel: 'Information Review',
      recommendedAction: requiredActions[0],
    };
  }

  return {
    actionType: 'no_action_required',
    actionLabel: 'No Action Required',
    recommendedAction: 'No immediate response or action required',
  };
}

function decodeBase64Url(encoded = '') {
  if (!encoded) return '';
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function stripHtmlSafely(html = '') {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function collectMimeParts(part, acc = { plain: [], html: [] }) {
  if (!part) return acc;

  const mimeType = (part.mimeType || '').toLowerCase();
  const isAttachment = Boolean(part.filename && part.filename.trim());

  if (!isAttachment && part.body?.data) {
    if (mimeType === 'text/plain') {
      acc.plain.push(decodeBase64Url(part.body.data));
    } else if (mimeType === 'text/html') {
      acc.html.push(decodeBase64Url(part.body.data));
    }
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      collectMimeParts(child, acc);
    }
  }

  return acc;
}

function extractBody(message) {
  const { plain, html } = collectMimeParts(message?.payload);
  const plainText = plain.join('\n').trim();
  if (plainText) return plainText;

  const htmlText = stripHtmlSafely(html.join('\n'));
  if (htmlText) return htmlText;

  return (message?.snippet || '').trim() || '(Empty message body)';
}

function parseHeaderMap(headers = []) {
  const map = {};
  if (!Array.isArray(headers)) return map;
  for (const header of headers) {
    if (header?.name) {
      map[header.name.toLowerCase()] = header.value || '';
    }
  }
  return map;
}

function parseRecipients(toHeader = '') {
  if (!toHeader) return [];
  return toHeader
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseReceivedDate(dateHeader, internalDate) {
  if (dateHeader) {
    const parsed = new Date(dateHeader);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (internalDate) {
    const ms = Number(internalDate);
    if (!Number.isNaN(ms)) return new Date(ms);
  }
  return new Date();
}

function normalizeGmailMessage(rawMessage) {
  const headers = parseHeaderMap(rawMessage?.payload?.headers);
  const labelIds = Array.isArray(rawMessage?.labelIds) ? rawMessage.labelIds : [];

  return {
    gmailMessageId: rawMessage.id,
    threadId: rawMessage.threadId || '',
    subject: (headers.subject || '').trim() || '(No Subject)',
    from: (headers.from || '').trim() || 'Unknown Sender',
    replyTo: (headers['reply-to'] || '').trim(),
    to: parseRecipients(headers.to),
    body: extractBody(rawMessage),
    receivedAt: parseReceivedDate(headers.date, rawMessage.internalDate),
    isRead: !labelIds.includes('UNREAD'),
    labels: labelIds,
  };
}

/**
 * Fetch real emails from Gmail, classify newly synced messages via Gemini, and upsert in MongoDB.
 */
export async function syncGmailMessages(
  { maxResults = 15, pageToken = '', unreadOnly = false } = {},
  connectedAccount = null
) {
  const { oauth2Client, account } = await getAuthenticatedGmailClient(connectedAccount);
  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

  const listParams = {
    userId: 'me',
    maxResults: Math.min(Math.max(Number(maxResults) || 15, 1), 50),
  };
  if (pageToken) listParams.pageToken = pageToken;
  if (unreadOnly) listParams.q = 'is:unread';

  const listResponse = await gmail.users.messages.list(listParams);
  const messageRefs = listResponse?.data?.messages || [];

  let syncedCount = 0;
  let newCount = 0;

  for (const ref of messageRefs) {
    if (!ref?.id) continue;

    const existing = await Email.findOne({ gmailMessageId: ref.id });
    const fullRes = await gmail.users.messages.get({
      userId: 'me',
      id: ref.id,
      format: 'full',
    });

    const parsed = normalizeGmailMessage(fullRes.data);
    let classificationUpdate = {};

    const needsClassification =
      !existing ||
      !existing.classificationReason ||
      existing.classificationReason === 'Pending AI classification';

    if (!existing) {
      newCount += 1;
    }

    if (needsClassification) {
      try {
        const classification = await classifyEmail({
          subject: parsed.subject,
          body: parsed.body.slice(0, 6000),
        });
        classificationUpdate = {
          category: classification.category || 'Other',
          priority: classification.priority || 'Medium',
          requiresReply: Boolean(classification.requiresReply),
          sentiment: classification.sentiment || 'Neutral',
          classificationReason: classification.reason || '',
        };
      } catch (classifyErr) {
        await recordAutomationLogOnce({
          action: 'email_classify',
          status: 'failed',
          emailId: existing?._id || null,
          details: `Classification failed for "${parsed.subject}": ${classifyErr.message}`,
        });
        classificationUpdate = {
          category: existing?.category || 'Other',
          priority: existing?.priority || 'Medium',
          requiresReply: existing?.requiresReply ?? false,
          sentiment: existing?.sentiment || 'Neutral',
          classificationReason: 'Pending AI classification',
        };
      }
    }

    const savedEmail = await Email.findOneAndUpdate(
      { gmailMessageId: parsed.gmailMessageId },
      {
        $set: {
          threadId: parsed.threadId,
          from: parsed.from,
          replyTo: parsed.replyTo,
          to: parsed.to,
          subject: parsed.subject,
          body: parsed.body,
          receivedAt: parsed.receivedAt,
          isRead: parsed.isRead,
          labels: parsed.labels,
          ...classificationUpdate,
        },
      },
      { upsert: true, new: true }
    );

    if (needsClassification && savedEmail?._id) {
      try {
        const decision = await generateAndSaveDecision(savedEmail._id);
        await proposeAndExecuteForDecision(decision);
      } catch {
        // Keep sync resilient if decision/follow-up extraction hits a transient error
      }
    }

    syncedCount += 1;
  }

  account.lastSyncedAt = new Date();
  await account.save();

  await recordAutomationLogOnce({
    action: 'gmail_sync',
    status: 'success',
    details: `Synchronized ${syncedCount} email(s) (${newCount} new)`,
    metadata: {
      syncedCount,
      newCount,
      unreadOnly: Boolean(unreadOnly),
    },
  });

  return {
    syncedCount,
    newCount,
    nextPageToken: listResponse?.data?.nextPageToken || null,
    resultSizeEstimate: listResponse?.data?.resultSizeEstimate || syncedCount,
    lastSyncedAt: account.lastSyncedAt,
  };
}

/**
 * List persisted emails from MongoDB with pagination and filtering.
 */
export async function listEmails({
  page = 1,
  limit = 15,
  category = '',
  priority = '',
  unreadOnly = false,
} = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 50);

  const filter = {};
  if (category && category !== 'All') filter.category = category;
  if (priority && priority !== 'All') filter.priority = priority;
  if (unreadOnly) filter.isRead = false;

  const [messages, total] = await Promise.all([
    Email.find(filter)
      .sort({ receivedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Email.countDocuments(filter),
  ]);

  return {
    messages,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

/**
 * Retrieve a single email by MongoDB _id or gmailMessageId, along with saved summaries and drafts.
 */
export async function getEmailDetail(id) {
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : { gmailMessageId: id };

  const email = await Email.findOne(query).lean();
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  const [summary, drafts] = await Promise.all([
    EmailSummary.findOne({ emailId: email._id }).sort({ createdAt: -1 }).lean(),
    ReplyDraft.find({ emailId: email._id }).sort({ createdAt: -1 }).lean(),
  ]);

  return { email, summary, drafts };
}

/**
 * Classify (or re-classify) a persisted email with Gemini and save results in Email.
 */
export async function classifyPersistedEmail(id) {
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : { gmailMessageId: id };

  const email = await Email.findOne(query);
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  const classification = await classifyEmail({
    subject: email.subject,
    body: email.body.slice(0, 6000),
  });

  email.category = classification.category || 'Other';
  email.priority = classification.priority || 'Medium';
  email.requiresReply = Boolean(classification.requiresReply);
  email.sentiment = classification.sentiment || 'Neutral';
  email.classificationReason = classification.reason || '';
  await email.save();

  await recordAutomationLogOnce({
    action: 'email_classify',
    status: 'success',
    emailId: email._id,
    details: `Classified "${email.subject}" as ${email.category} (${email.priority})`,
  });

  return email.toObject();
}

/**
 * Generate and persist an AI summary in EmailSummary for a synchronized email.
 */
export async function createEmailSummary(id) {
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : { gmailMessageId: id };

  const email = await Email.findOne(query);
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  const aiSummary = await summarizeEmail({
    subject: email.subject,
    body: email.body.slice(0, 8000),
    receivedAt: email.receivedAt || new Date(),
  });

  const followups = normalizeAndDeduplicateFollowups(email._id, aiSummary.followups || [], {
    onlyUpcoming: true,
    referenceDate: email.receivedAt || new Date(),
  });
  const datesAndDeadlines = followups.map(
    (f) => `${f.date}${f.time ? ` ${f.time}` : ''} (${f.eventType || f.dateType})`
  );

  const saved = await EmailSummary.findOneAndUpdate(
    { emailId: email._id },
    {
      $set: {
        emailId: email._id,
        summary: aiSummary.summary,
        importantPoints: aiSummary.importantPoints || [],
        datesAndDeadlines,
        followups,
        requiredActions: aiSummary.requiredActions || [],
        model: env.geminiModel,
      },
    },
    { upsert: true, new: true, sort: { createdAt: -1 } }
  );

  await recordAutomationLogOnce({
    action: 'email_summarize',
    status: 'success',
    emailId: email._id,
    details: `Generated AI summary for "${email.subject}"`,
  });

  return saved.toObject();
}

/**
 * Safely reprocess only unclassified emails sequentially:
 * analyze -> generate decision -> evaluate risk -> execute permitted internal actions.
 */
export async function reprocessUnclassifiedEmails(limit = 25) {
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 50);
  const pendingEmails = await Email.find({
    $or: [
      { classificationReason: 'Pending AI classification' },
      { classificationReason: '' },
      { classificationReason: { $exists: false } },
    ],
  })
    .sort({ receivedAt: -1 })
    .limit(safeLimit);

  let processedCount = 0;
  let failedCount = 0;
  let actionsExecuted = 0;
  const failedEmails = [];

  for (const email of pendingEmails) {
    try {
      const decision = await generateAndSaveDecision(email._id);
      const { action } = await proposeAndExecuteForDecision(decision);
      if (action?.executionStatus === 'executed') {
        actionsExecuted += 1;
      }
      processedCount += 1;
    } catch (err) {
      failedCount += 1;
      failedEmails.push({
        id: String(email._id),
        subject: email.subject,
        error: err?.message || 'Processing failed',
      });
      await recordAutomationLogOnce({
        action: 'email_classify',
        status: 'failed',
        emailId: email._id,
        details: `Processing failed for "${email.subject}": ${err?.message || 'Unknown error'}`,
      });
    }
  }

  return {
    totalPending: pendingEmails.length,
    processedCount,
    failedCount,
    actionsExecuted,
    failedEmails,
  };
}

/**
 * Generate and persist a reply draft in ReplyDraft without sending any email.
 */
export async function createEmailReplyDraft(
  id,
  tone = 'Professional',
  connectedAccount = null,
  replyGeneratorOverride = null
) {
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : { gmailMessageId: id };

  const email = await Email.findOne(query);
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  if (email.requiresReply !== true) {
    const err = new Error(
      'Reply draft cannot be created because this email does not require a reply (requiresReply is false).'
    );
    err.statusCode = 400;
    throw err;
  }

  const existingSent = await ReplyDraft.findOne({
    emailId: email._id,
    status: 'sent',
  })
    .sort({ sentAt: -1, createdAt: -1 })
    .lean();

  if (existingSent || email.replySent === true) {
    const err = new Error('A reply has already been sent for this email.');
    err.statusCode = 409;
    throw err;
  }

  const existingPending = await ReplyDraft.findOne({
    emailId: email._id,
    status: { $in: ['pending_approval', 'draft', 'approved'] },
  })
    .sort({ createdAt: -1 })
    .lean();

  if (existingPending) {
    return { draft: existingPending, reusedExisting: true };
  }

  const senderName =
    connectedAccount?.displayName || (await getActiveAccountDisplayName(connectedAccount));
  const generateFn = replyGeneratorOverride || generateReply;

  let resolvedRecipientHeader = email.replyTo || email.from || '';
  try {
    const resolved = resolveReplyRecipient(
      email,
      connectedAccount?.emailAddress || '',
      { allowSelfReply: true }
    );
    resolvedRecipientHeader = resolved.toHeader;
  } catch {
    // Keep fallback header when recipient validation runs at send time
  }

  let aiReply;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      aiReply = await generateFn({
        subject: email.subject,
        body: email.body.slice(0, 8000),
        tone,
        senderName,
        recipient: email.from,
      });
      break;
    } catch (err) {
      lastErr = err;
      const transient = [429, 502, 503].includes(err?.statusCode);
      if (!transient || attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, (attempt + 1) * 1500));
    }
  }
  if (!aiReply) throw lastErr;

  const saved = await ReplyDraft.create({
    emailId: email._id,
    connectedAccountId: connectedAccount?._id || null,
    connectedAccountEmail: connectedAccount?.emailAddress || '',
    recipient: resolvedRecipientHeader,
    subject: aiReply.subject || `Re: ${email.subject}`,
    tone: aiReply.tone || tone,
    draft: aiReply.draft,
    status: 'pending_approval',
    model: env.geminiModel,
  });

  await recordAutomationLogOnce({
    action: 'reply_draft_generate',
    status: 'success',
    emailId: email._id,
    details: `Generated ${saved.tone} reply draft for "${email.subject}"`,
  });

  return { draft: saved.toObject(), reusedExisting: false };
}

/**
 * Return real agent overview statistics, attention-required emails, and recent activity logs.
 */
export async function getAgentOverviewData() {
  const [
    totalEmails,
    emailsAnalyzedCount,
    pendingAnalysisCount,
    draftsAwaitingApprovalCount,
    actionsAwaitingApprovalCount,
    draftsApprovedCount,
    draftsApprovedDistinctIds,
    actionsExecutedCount,
    followupsResult,
    actionCenterResult,
    recentActivity,
  ] = await Promise.all([
    Email.countDocuments(),
    Email.countDocuments({
      classificationReason: { $nin: ['', 'Pending AI classification'] },
    }),
    Email.countDocuments({
      $or: [
        { classificationReason: 'Pending AI classification' },
        { classificationReason: '' },
        { classificationReason: { $exists: false } },
      ],
    }),
    ReplyDraft.countDocuments({ status: { $in: ['pending_approval', 'draft'] } }),
    AgentAction.countDocuments({ approvalStatus: 'pending_approval' }),
    ReplyDraft.countDocuments({ status: 'approved' }),
    ReplyDraft.distinct('emailId', { status: 'approved' }),
    AgentAction.countDocuments({ executionStatus: 'executed' }),
    listFollowups(),
    listActionCenterItems(),
    AutomationLog.find()
      .sort({ executedAt: -1 })
      .limit(8)
      .populate('emailId', 'subject from')
      .lean(),
  ]);

  const attentionItems = actionCenterResult.items.filter(
    (item) =>
      ['reply_required', 'deadline_tracking', 'information_review', 'document_or_information_request'].includes(
        item.actionType
      ) && !(item.actionType === 'reply_required' && item.hasSentReply)
  );

  return {
    metrics: {
      totalEmails,
      emailsAnalyzedCount,
      pendingAnalysisCount,
      attentionRequiredCount: attentionItems.length,
      draftsAwaitingApprovalCount: draftsAwaitingApprovalCount + actionsAwaitingApprovalCount,
      draftsApprovedCount,
      draftsApprovedDistinctEmails: draftsApprovedDistinctIds.length,
      actionsExecutedCount,
      upcomingFollowupsCount: followupsResult.followups.length,
    },
    attentionEmails: attentionItems.slice(0, 5),
    recentActivity,
  };
}

/**
 * List reply drafts with their parent email context for human approval (never auto-sends).
 */
export async function listReplyDrafts(connectedEmail = '') {
  const drafts = await ReplyDraft.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('emailId', 'subject from replyTo receivedAt category priority body')
    .lean();

  return drafts.map((d) => {
    let resolvedRecipient = null;
    if (d.emailId) {
      try {
        const res = resolveReplyRecipient(d.emailId, connectedEmail, { allowSelfReply: false });
        resolvedRecipient = {
          address: res.address,
          toHeader: res.toHeader,
          source: res.source,
          blockedReason: null,
        };
      } catch (err) {
        resolvedRecipient = {
          address: '',
          toHeader: d.emailId.replyTo || d.emailId.from || '',
          source: d.emailId.replyTo ? 'reply-to' : 'from',
          blockedReason: err.message,
        };
      }
    }
    return { ...d, resolvedRecipient };
  });
}

/**
 * Update a reply draft's content or approval status (draft, approved, discarded). Never sends email.
 */
export async function updateReplyDraftStatus(draftId, { status, draft, subject } = {}) {
  if (!mongoose.Types.ObjectId.isValid(draftId)) {
    const err = new Error('Invalid draft ID');
    err.statusCode = 400;
    throw err;
  }

  const existing = await ReplyDraft.findById(draftId);
  if (!existing) {
    const err = new Error('Reply draft not found');
    err.statusCode = 404;
    throw err;
  }

  const allowedStatuses = ['pending_approval', 'draft', 'approved', 'discarded'];
  if (status && !allowedStatuses.includes(status)) {
    const err = new Error('Invalid draft status');
    err.statusCode = 400;
    throw err;
  }

  const previousStatus = existing.status;
  if (typeof draft === 'string' && draft.trim()) existing.draft = draft.trim();
  if (typeof subject === 'string' && subject.trim()) existing.subject = subject.trim();
  if (status) existing.status = status;
  if (status === 'approved' && previousStatus !== 'approved') {
    existing.approvedAt = new Date();
  }

  await existing.save();

  if ((status === 'approved' || status === 'discarded') && status !== previousStatus) {
    await recordAutomationLogOnce({
      action: status === 'approved' ? 'reply_draft_approved' : 'reply_draft_rejected',
      status: 'success',
      emailId: existing.emailId,
      details: `Draft "${existing.subject}" marked as ${status} (not sent automatically)`,
    });
  }

  return ReplyDraft.findById(existing._id)
    .populate('emailId', 'subject from receivedAt category priority body')
    .lean();
}

function sanitizeHeader(value = '') {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Build a base64url-encoded RFC 2822 MIME email for Gmail users.messages.send.
 */
export function buildReplyMimeRaw({
  from,
  to,
  subject,
  body,
  inReplyTo = '',
  references = '',
}) {
  const headers = [
    `From: ${sanitizeHeader(from)}`,
    `To: ${sanitizeHeader(to)}`,
    `Subject: ${sanitizeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];

  if (inReplyTo) headers.push(`In-Reply-To: ${sanitizeHeader(inReplyTo)}`);
  if (references) headers.push(`References: ${sanitizeHeader(references)}`);

  const mime = `${headers.join('\r\n')}\r\n\r\n${String(body || '')}`;
  return Buffer.from(mime, 'utf8').toString('base64url');
}

/**
 * Send an approved (or explicitly approved-and-confirmed) ReplyDraft via Gmail API.
 * Enforces idempotency, never sends rejected drafts, and marks 'sent' only after Gmail confirms.
 */
export async function sendReplyDraft(
  draftId,
  { approveIfPending = false, confirmSend = false, allowSelfReply = false } = {},
  connectedAccount = null,
  gmailSenderOverride = null
) {
  if (!confirmSend) {
    const err = new Error('Explicit user confirmation is required before sending an email.');
    err.statusCode = 400;
    throw err;
  }

  if (!mongoose.Types.ObjectId.isValid(draftId)) {
    const err = new Error('Invalid draft ID');
    err.statusCode = 400;
    throw err;
  }

  const existing = await ReplyDraft.findById(draftId);
  if (!existing) {
    const err = new Error('Reply draft not found');
    err.statusCode = 404;
    throw err;
  }

  if (existing.status === 'discarded') {
    const err = new Error('Rejected drafts cannot be sent.');
    err.statusCode = 403;
    throw err;
  }

  if (existing.status === 'sent') {
    const populated = await ReplyDraft.findById(existing._id)
      .populate('emailId', 'subject from receivedAt category priority body threadId gmailMessageId')
      .lean();
    return { draft: populated, deduplicated: true };
  }

  if ((existing.status === 'draft' || existing.status === 'pending_approval') && !approveIfPending) {
    const err = new Error('Pending drafts must be explicitly approved before sending.');
    err.statusCode = 403;
    throw err;
  }

  const email = await Email.findById(existing.emailId).lean();
  if (!email) {
    const err = new Error('Associated original email not found.');
    err.statusCode = 404;
    throw err;
  }

  // Strictly validate recipient on backend before acquiring send lock or calling Gmail
  const connectedEmailForCheck = connectedAccount?.emailAddress || '';
  const preResolved = resolveReplyRecipient(email, connectedEmailForCheck, { allowSelfReply });

  if ((existing.status === 'draft' || existing.status === 'pending_approval') && approveIfPending) {
    existing.status = 'approved';
    existing.approvedAt = new Date();
    await existing.save();
  }

  // Atomic idempotency lock to prevent duplicate sends from concurrent clicks
  const locked = await ReplyDraft.findOneAndUpdate(
    { _id: existing._id, status: 'approved', sendInProgress: { $ne: true } },
    { $set: { sendInProgress: true, sendError: '' } },
    { returnDocument: 'after' }
  );

  if (!locked) {
    const current = await ReplyDraft.findById(existing._id)
      .populate('emailId', 'subject from receivedAt category priority body')
      .lean();
    if (current?.status === 'sent') {
      return { draft: current, deduplicated: true };
    }
    const err = new Error('Draft is already being sent. Please wait.');
    err.statusCode = 409;
    throw err;
  }

  try {
    let account;
    let sendFn;

    if (gmailSenderOverride) {
      account = connectedAccount || { emailAddress: 'test@example.com', displayName: '' };
      sendFn = gmailSenderOverride;
    } else {
      const auth = await getAuthenticatedGmailClient(connectedAccount);
      account = auth.account;

      if (
        Array.isArray(account.grantedScopes) &&
        account.grantedScopes.length > 0 &&
        !account.grantedScopes.includes(GMAIL_SEND_SCOPE)
      ) {
        const scopeErr = new Error(
          'Gmail send permission not granted. Please disconnect and reconnect Gmail in Settings.'
        );
        scopeErr.statusCode = 403;
        throw scopeErr;
      }

      const gmail = google.gmail({ version: 'v1', auth: auth.oauth2Client });
      sendFn = (requestBody) =>
        gmail.users.messages.send({ userId: 'me', requestBody });
    }

    const resolved = resolveReplyRecipient(email, account.emailAddress, { allowSelfReply });
    const fromHeader = account.displayName?.trim()
      ? `"${sanitizeHeader(account.displayName)}" <${account.emailAddress}>`
      : account.emailAddress;

    const messageRef = email.gmailMessageId ? `<${email.gmailMessageId}@mail.gmail.com>` : '';
    const raw = buildReplyMimeRaw({
      from: fromHeader,
      to: resolved.toHeader,
      subject: locked.subject,
      body: locked.draft,
      inReplyTo: messageRef,
      references: messageRef,
    });

    const sendRes = await sendFn({
      raw,
      threadId: email.threadId || undefined,
    });

    const sentMessageId = sendRes?.data?.id;
    if (!sentMessageId) {
      throw new Error('Gmail API did not return a sent message ID.');
    }

    locked.status = 'sent';
    locked.sentMessageId = sentMessageId;
    locked.sentThreadId = sendRes?.data?.threadId || email.threadId || '';
    locked.sentTo = resolved.toHeader;
    locked.sentAt = new Date();
    locked.sendInProgress = false;
    locked.sendError = '';
    await locked.save();

    await Promise.all([
      Email.findByIdAndUpdate(email._id, {
        $set: {
          replySent: true,
          replySentAt: locked.sentAt,
          lastSentMessageId: sentMessageId,
        },
      }),
      ReplyDraft.updateMany(
        {
          emailId: email._id,
          _id: { $ne: locked._id },
          status: { $in: ['pending_approval', 'draft', 'approved'] },
        },
        {
          $set: {
            status: 'discarded',
            sendError: 'Superseded by sent reply',
          },
        }
      ),
      AgentAction.updateMany(
        {
          emailId: email._id,
          actionType: { $in: ['create_reply_draft', 'reply_required'] },
          executionStatus: { $ne: 'executed' },
        },
        {
          $set: {
            approvalStatus: 'approved',
            executionStatus: 'executed',
            executedAt: locked.sentAt,
            result: {
              draftId: String(locked._id),
              sentMessageId,
              sentTo: resolved.toHeader,
            },
          },
        }
      ),
    ]);

    await recordAutomationLogOnce({
      action: 'reply_sent',
      status: 'success',
      emailId: email._id,
      details: `Sent reply "${locked.subject}" to ${resolved.toHeader} (Gmail ID: ${sentMessageId})`,
      metadata: {
        draftId: String(locked._id),
        sentMessageId,
        sentThreadId: locked.sentThreadId,
        sentTo: resolved.toHeader,
      },
    });

    const populated = await ReplyDraft.findById(locked._id)
      .populate('emailId', 'subject from receivedAt category priority body')
      .lean();
    return { draft: populated, deduplicated: false };
  } catch (err) {
    locked.sendInProgress = false;
    locked.sendError = err?.message || 'Failed to send email via Gmail';
    await locked.save().catch(() => {});

    await recordAutomationLogOnce({
      action: 'reply_send_failed',
      status: 'failed',
      emailId: email._id,
      details: `Failed to send reply "${locked.subject}": ${locked.sendError}`,
    }).catch(() => {});

    throw err;
  }
}

/**
 * Return deduplicated upcoming follow-ups using ONLY the latest EmailSummary per emailId.
 * Ignores legacy "Email received date" strings, invalid dates, and past dates.
 */
export async function listFollowups() {
  const [allSummaries, pendingReplyCandidates, sentDraftEmailIds] = await Promise.all([
    EmailSummary.find()
      .sort({ createdAt: -1 })
      .populate('emailId', 'subject from receivedAt category priority requiresReply replySent')
      .lean(),
    Email.find({
      requiresReply: true,
      replySent: { $ne: true },
      classificationReason: { $nin: ['', 'Pending AI classification'] },
    })
      .sort({ receivedAt: -1 })
      .limit(30)
      .select('subject from receivedAt category priority classificationReason')
      .lean(),
    ReplyDraft.distinct('emailId', { status: 'sent' }),
  ]);

  const sentEmailIdSet = new Set(sentDraftEmailIds.map((id) => String(id)));
  const pendingReplies = pendingReplyCandidates.filter(
    (email) => !sentEmailIdSet.has(String(email._id))
  );

  // Keep only the latest EmailSummary per emailId
  const latestByEmail = new Map();
  for (const summary of allSummaries) {
    const email = summary.emailId;
    if (!email?._id) continue;
    const key = String(email._id);
    if (!latestByEmail.has(key)) {
      latestByEmail.set(key, summary);
    }
  }

  const seen = new Set();
  const followups = [];

  for (const summary of latestByEmail.values()) {
    const email = summary.emailId;
    const validItems = getValidSummaryFollowups(summary, email.receivedAt || new Date());

    for (const item of validItems) {
      const date = (item.date || '').trim();
      const action = (item.action || '').trim();
      if (!date || !action) continue;
      const dedupKey = `${String(email._id)}::${date.toLowerCase()}::${action.toLowerCase()}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      followups.push({
        key: dedupKey,
        emailId: email._id,
        emailSubject: email.subject,
        emailFrom: email.from,
        date,
        time: item.time || '',
        dateType: item.dateType || 'event',
        eventType: item.eventType || item.dateType || 'event',
        eventTitle: item.eventTitle || action,
        trackingStatus: 'Upcoming',
        action,
        sourceContext: item.sourceContext || '',
      });
    }
  }

  return { followups, pendingReplies };
}

/**
 * Return Action Center items enriched with Gemini summary and specific action classification.
 */
export async function listActionCenterItems() {
  const emails = await Email.find()
    .sort({ receivedAt: -1 })
    .limit(50)
    .lean();

  const emailIds = emails.map((e) => e._id);
  const [summaries, decisions, actions, relevantDrafts] = await Promise.all([
    EmailSummary.find({ emailId: { $in: emailIds } }).sort({ createdAt: -1 }).lean(),
    EmailDecision.find({ emailId: { $in: emailIds } }).lean(),
    AgentAction.find({ emailId: { $in: emailIds } }).sort({ createdAt: -1 }).lean(),
    ReplyDraft.find({
      emailId: { $in: emailIds },
      status: { $in: ['pending_approval', 'draft', 'approved', 'sent'] },
    })
      .sort({ createdAt: -1 })
      .select('emailId _id subject status sentAt sentMessageId')
      .lean(),
  ]);

  const pendingDraftByEmail = new Map();
  const sentDraftByEmail = new Map();
  for (const d of relevantDrafts) {
    const k = String(d.emailId);
    if (d.status === 'sent') {
      if (!sentDraftByEmail.has(k)) sentDraftByEmail.set(k, d);
    } else if (!pendingDraftByEmail.has(k)) {
      pendingDraftByEmail.set(k, d);
    }
  }

  const latestSummaryByEmail = new Map();
  for (const s of summaries) {
    const k = String(s.emailId);
    if (!latestSummaryByEmail.has(k)) latestSummaryByEmail.set(k, s);
  }

  const decisionByEmail = new Map();
  for (const d of decisions) {
    decisionByEmail.set(String(d.emailId), d);
  }

  const latestActionByEmail = new Map();
  for (const a of actions) {
    const k = String(a.emailId);
    if (!latestActionByEmail.has(k)) latestActionByEmail.set(k, a);
  }

  const items = emails.map((email) => {
    const key = String(email._id);
    const summary = latestSummaryByEmail.get(key) || null;
    const decision = decisionByEmail.get(key) || null;
    const latestAction = latestActionByEmail.get(key) || null;
    const recommendation = buildActionRecommendation(email, summary);
    const pendingDraft = pendingDraftByEmail.get(key) || null;
    const sentDraft = sentDraftByEmail.get(key) || null;
    const hasSentReply = Boolean(sentDraft) || Boolean(email.replySent);
    const hasPendingDraft = email.requiresReply === true && !hasSentReply && Boolean(pendingDraft);
    const replyStatus = hasSentReply
      ? 'sent'
      : pendingDraft
        ? pendingDraft.status === 'approved'
          ? 'approved'
          : 'pending_approval'
        : 'none';

    return {
      ...email,
      actionType: decision?.decisionType || recommendation.actionType,
      actionLabel: recommendation.actionLabel,
      recommendedAction: decision?.recommendedAction || recommendation.recommendedAction,
      intent: decision?.intent || null,
      riskLevel: decision?.riskLevel || 'low',
      confidence: decision?.confidence ?? null,
      requiresApproval: Boolean(decision?.requiresApproval),
      decisionStatus: decision?.status || null,
      decisionId: decision?._id || null,
      latestAction,
      hasPendingDraft,
      pendingDraftId: hasPendingDraft ? pendingDraft?._id || null : null,
      hasSentReply,
      replyStatus,
      sentAt: sentDraft?.sentAt || email.replySentAt || null,
      sentMessageId: sentDraft?.sentMessageId || email.lastSentMessageId || '',
      summary: summary?.summary || null,
      requiredActions: summary?.requiredActions || [],
      followups: summary?.followups || [],
    };
  });

  return { items };
}

/**
 * Return chronological agent activity logs with related email context.
 */
export async function listAgentActivity(limit = 40) {
  const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
  return AutomationLog.find()
    .sort({ executedAt: -1 })
    .limit(safeLimit)
    .populate('emailId', 'subject from category priority')
    .lean();
}
