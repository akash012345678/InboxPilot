import {
  syncGmailMessages,
  listEmails,
  getEmailDetail,
  classifyPersistedEmail,
  createEmailSummary,
  createEmailReplyDraft,
} from '../services/gmail.service.js';

const ALLOWED_TONES = ['Professional', 'Friendly', 'Formal', 'Concise'];

/**
 * GET /api/gmail/messages
 */
export async function getMessages(req, res, next) {
  try {
    const { page, limit, category, priority, unreadOnly } = req.query;
    const result = await listEmails({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 15,
      category: typeof category === 'string' ? category : '',
      priority: typeof priority === 'string' ? priority : '',
      unreadOnly: unreadOnly === 'true',
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/messages/:id
 */
export async function getMessageById(req, res, next) {
  try {
    const detail = await getEmailDetail(req.params.id);
    return res.status(200).json(detail);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/sync
 */
export async function syncMessages(req, res, next) {
  try {
    const { maxResults, pageToken, unreadOnly } = req.body || {};
    const result = await syncGmailMessages(
      {
        maxResults: maxResults ? Number(maxResults) : 15,
        pageToken: typeof pageToken === 'string' ? pageToken : '',
        unreadOnly: Boolean(unreadOnly),
      },
      req.connectedAccount
    );
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/messages/:id/classify
 */
export async function classifyMessageById(req, res, next) {
  try {
    const email = await classifyPersistedEmail(req.params.id);
    return res.status(200).json({ email });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/messages/:id/summarize
 */
export async function summarizeMessageById(req, res, next) {
  try {
    const summary = await createEmailSummary(req.params.id);
    return res.status(200).json({ summary });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/messages/:id/draft-reply
 */
export async function draftReplyForMessageById(req, res, next) {
  try {
    const tone = ALLOWED_TONES.includes(req.body?.tone) ? req.body.tone : 'Professional';
    const draft = await createEmailReplyDraft(req.params.id, tone);
    return res.status(200).json({ draft });
  } catch (error) {
    return next(error);
  }
}
