import mongoose from 'mongoose';
import { google } from 'googleapis';
import { getAuthenticatedGmailClient } from './googleAuth.service.js';
import { classifyEmail, summarizeEmail, generateReply } from './gemini.service.js';
import { Email, EmailSummary, ReplyDraft, AutomationLog } from '../models/index.js';
import env from '../config/env.js';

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
        await AutomationLog.create({
          action: 'email_classify',
          status: 'failed',
          emailId: existing?._id || null,
          details: `Classification failed for "${parsed.subject}": ${classifyErr.message}`,
          executedAt: new Date(),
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

    await Email.findOneAndUpdate(
      { gmailMessageId: parsed.gmailMessageId },
      {
        $set: {
          threadId: parsed.threadId,
          from: parsed.from,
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

    syncedCount += 1;
  }

  account.lastSyncedAt = new Date();
  await account.save();

  await AutomationLog.create({
    action: 'gmail_sync',
    status: 'success',
    details: `Synchronized ${syncedCount} email(s) (${newCount} new)`,
    metadata: {
      syncedCount,
      newCount,
      unreadOnly: Boolean(unreadOnly),
    },
    executedAt: new Date(),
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

  await AutomationLog.create({
    action: 'email_classify',
    status: 'success',
    emailId: email._id,
    details: `Classified "${email.subject}" as ${email.category} (${email.priority})`,
    executedAt: new Date(),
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
  });

  const saved = await EmailSummary.create({
    emailId: email._id,
    summary: aiSummary.summary,
    importantPoints: aiSummary.importantPoints || [],
    datesAndDeadlines: aiSummary.datesAndDeadlines || [],
    requiredActions: aiSummary.requiredActions || [],
    model: env.geminiModel,
  });

  await AutomationLog.create({
    action: 'email_summarize',
    status: 'success',
    emailId: email._id,
    details: `Generated AI summary for "${email.subject}"`,
    executedAt: new Date(),
  });

  return saved.toObject();
}

/**
 * Generate and persist a reply draft in ReplyDraft without sending any email.
 */
export async function createEmailReplyDraft(id, tone = 'Professional') {
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : { gmailMessageId: id };

  const email = await Email.findOne(query);
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  const aiReply = await generateReply({
    subject: email.subject,
    body: email.body.slice(0, 8000),
    tone,
  });

  const saved = await ReplyDraft.create({
    emailId: email._id,
    subject: aiReply.subject || `Re: ${email.subject}`,
    tone: aiReply.tone || tone,
    draft: aiReply.draft,
    status: 'draft',
    model: env.geminiModel,
  });

  await AutomationLog.create({
    action: 'reply_draft_generate',
    status: 'success',
    emailId: email._id,
    details: `Generated ${saved.tone} reply draft for "${email.subject}"`,
    executedAt: new Date(),
  });

  return saved.toObject();
}
