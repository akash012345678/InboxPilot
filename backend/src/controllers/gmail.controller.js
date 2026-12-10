import {
  syncGmailMessages,
  listEmails,
  getEmailDetail,
  classifyPersistedEmail,
  createEmailSummary,
  createEmailReplyDraft,
  getAgentOverviewData,
  listReplyDrafts,
  updateReplyDraftStatus,
  sendReplyDraft,
  listFollowups,
  listActionCenterItems,
  listAgentActivity,
  reprocessUnclassifiedEmails,
} from '../services/gmail.service.js';
import {
  generateAndSaveDecision,
  listDecisions,
  listAgentMemory,
} from '../services/decisionEngine.service.js';
import {
  proposeAndExecuteForDecision,
  approveAgentAction,
  rejectAgentAction,
  listAgentActions,
} from '../services/actionExecution.service.js';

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
    const { draft, reusedExisting } = await createEmailReplyDraft(
      req.params.id,
      tone,
      req.connectedAccount
    );
    return res.status(200).json({ draft, reusedExisting });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/overview
 */
export async function getOverview(req, res, next) {
  try {
    const data = await getAgentOverviewData();
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/drafts
 */
export async function getDrafts(req, res, next) {
  try {
    const drafts = await listReplyDrafts(req.connectedAccount?.emailAddress || '');
    return res.status(200).json({ drafts });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/gmail/drafts/:draftId
 */
export async function patchDraft(req, res, next) {
  try {
    const { status, draft, subject } = req.body || {};
    const updated = await updateReplyDraftStatus(req.params.draftId, {
      status,
      draft,
      subject,
    });
    return res.status(200).json({ draft: updated });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/drafts/:draftId/send
 */
export async function postSendDraft(req, res, next) {
  try {
    const { approveIfPending = false, confirmSend = false } = req.body || {};
    const { draft, deduplicated } = await sendReplyDraft(
      req.params.draftId,
      { approveIfPending: Boolean(approveIfPending), confirmSend: Boolean(confirmSend) },
      req.connectedAccount
    );
    return res.status(200).json({ draft, deduplicated });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/followups
 */
export async function getFollowups(req, res, next) {
  try {
    const data = await listFollowups();
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/action-center
 */
export async function getActionCenter(req, res, next) {
  try {
    const data = await listActionCenterItems();
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/activity
 */
export async function getActivity(req, res, next) {
  try {
    const limit = req.query?.limit ? Number(req.query.limit) : 40;
    const logs = await listAgentActivity(limit);
    return res.status(200).json({ logs });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/reprocess-pending
 */
export async function reprocessPending(req, res, next) {
  try {
    const limit = req.body?.limit ? Number(req.body.limit) : 25;
    const result = await reprocessUnclassifiedEmails(limit);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/messages/:id/decide
 */
export async function decideMessageById(req, res, next) {
  try {
    const decision = await generateAndSaveDecision(req.params.id);
    return res.status(200).json({ decision });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/gmail/messages/:id/execute
 */
export async function executeMessageById(req, res, next) {
  try {
    const decision = await generateAndSaveDecision(req.params.id);
    const requestedActionType =
      typeof req.body?.actionType === 'string' ? req.body.actionType : null;
    const { action, deduplicated } = await proposeAndExecuteForDecision(decision, {
      requestedActionType,
    });
    return res.status(200).json({ decision, action, deduplicated });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/decisions
 */
export async function getDecisions(req, res, next) {
  try {
    const { decisionType, status, riskLevel, page, limit } = req.query;
    const result = await listDecisions({
      decisionType: typeof decisionType === 'string' ? decisionType : '',
      status: typeof status === 'string' ? status : '',
      riskLevel: typeof riskLevel === 'string' ? riskLevel : '',
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/actions
 */
export async function getActions(req, res, next) {
  try {
    const { executionStatus, approvalStatus, riskLevel, page, limit } = req.query;
    const result = await listAgentActions({
      executionStatus: typeof executionStatus === 'string' ? executionStatus : '',
      approvalStatus: typeof approvalStatus === 'string' ? approvalStatus : '',
      riskLevel: typeof riskLevel === 'string' ? riskLevel : '',
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 30,
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/gmail/actions/:actionId/approve
 */
export async function approveAction(req, res, next) {
  try {
    const action = await approveAgentAction(req.params.actionId);
    return res.status(200).json({ action });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/gmail/actions/:actionId/reject
 */
export async function rejectAction(req, res, next) {
  try {
    const action = await rejectAgentAction(req.params.actionId);
    return res.status(200).json({ action });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/gmail/agent-memory
 */
export async function getAgentMemory(req, res, next) {
  try {
    const limit = req.query?.limit ? Number(req.query.limit) : 30;
    const memories = await listAgentMemory(limit);
    return res.status(200).json({ memories });
  } catch (error) {
    return next(error);
  }
}
