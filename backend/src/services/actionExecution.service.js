import mongoose from 'mongoose';
import {
  Email,
  EmailSummary,
  ReplyDraft,
  EmailDecision,
  AgentAction,
  AgentMemory,
  AutomationLog,
} from '../models/index.js';
import env from '../config/env.js';
import { generateReply } from './gemini.service.js';
import { getActiveAccountDisplayName } from './googleAuth.service.js';
import { evaluateActionRisk, validateActionExecution } from './permission.service.js';
import { mapDecisionToActionType } from './decisionEngine.service.js';
import { normalizeAndDeduplicateFollowups } from '../utils/dateValidation.js';

const ACTION_REGISTRY = {
  async create_followup({ email, decision }) {
    const followups = normalizeAndDeduplicateFollowups(
      email._id,
      decision.detectedDates || [],
      { onlyUpcoming: true, referenceDate: email.receivedAt || new Date() }
    );
    const datesAndDeadlines = followups.map(
      (f) => `${f.date}${f.time ? ` ${f.time}` : ''} (${f.eventType || f.dateType})`
    );

    const summary = await EmailSummary.findOneAndUpdate(
      { emailId: email._id },
      {
        $set: {
          emailId: email._id,
          summary: decision.reason || email.classificationReason || email.subject,
          importantPoints: decision.importantInformation || [],
          datesAndDeadlines,
          followups,
          requiredActions: decision.recommendedAction ? [decision.recommendedAction] : [],
          model: env.geminiModel,
        },
      },
      { upsert: true, new: true, sort: { createdAt: -1 } }
    );

    return {
      summaryId: String(summary._id),
      followupCount: followups.length,
    };
  },

  async create_reply_draft({ email, decision }) {
    if (email.requiresReply !== true) {
      return {
        skipped: true,
        reason: 'Email does not require a reply (requiresReply is false).',
      };
    }

    const existingSent = await ReplyDraft.findOne({
      emailId: email._id,
      status: 'sent',
    }).lean();

    if (existingSent || email.replySent === true) {
      return {
        draftId: existingSent ? String(existingSent._id) : null,
        alreadySent: true,
      };
    }

    const existingDraft = await ReplyDraft.findOne({
      emailId: email._id,
      status: { $in: ['pending_approval', 'draft', 'approved'] },
    })
      .sort({ createdAt: -1 })
      .lean();

    if (existingDraft) {
      return {
        draftId: String(existingDraft._id),
        reusedExisting: true,
      };
    }

    const senderName = await getActiveAccountDisplayName();
    const aiReply = await generateReply({
      subject: email.subject,
      body: email.body.slice(0, 8000),
      tone: 'Professional',
      senderName,
      recipient: email.from,
    });

    const saved = await ReplyDraft.create({
      emailId: email._id,
      recipient: email.replyTo || email.from || '',
      subject: aiReply.subject || `Re: ${email.subject}`,
      tone: aiReply.tone || 'Professional',
      draft: aiReply.draft,
      status: 'pending_approval',
      model: env.geminiModel,
    });

    if (!saved?._id) {
      throw new Error('Failed to persist ReplyDraft in MongoDB');
    }

    return {
      draftId: String(saved._id),
      decisionType: decision.decisionType,
      note: 'Draft created for human approval; not sent.',
    };
  },

  async mark_for_review({ email, decision }) {
    decision.status = 'needs_review';
    await decision.save();
    return { emailId: String(email._id), markedForReview: true };
  },

  async record_information({ email, decision }) {
    await AgentMemory.findOneAndUpdate(
      { emailId: email._id },
      {
        $set: {
          emailId: email._id,
          sender: email.from,
          intent: decision.intent,
          lastProcessedAt: new Date(),
        },
        $addToSet: {
          importantFacts: { $each: decision.importantInformation || [] },
        },
      },
      { upsert: true }
    );
    return { recordedFacts: (decision.importantInformation || []).length };
  },

  async no_action({ email }) {
    return { emailId: String(email._id), message: 'No action required' };
  },
};

/**
 * Propose an AgentAction for a decision and execute it if permitted and low-risk.
 * Enforces idempotency so duplicate actions are never created or executed twice.
 */
export async function proposeAndExecuteForDecision(
  decisionOrId,
  { requestedActionType = null } = {}
) {
  const decision =
    typeof decisionOrId === 'string' || decisionOrId instanceof mongoose.Types.ObjectId
      ? await EmailDecision.findById(decisionOrId)
      : await EmailDecision.findById(decisionOrId?._id);

  if (!decision) {
    const err = new Error('EmailDecision not found');
    err.statusCode = 404;
    throw err;
  }

  const email = await Email.findById(decision.emailId);
  if (!email) {
    const err = new Error('Associated Email not found');
    err.statusCode = 404;
    throw err;
  }

  const actionType = requestedActionType || mapDecisionToActionType(decision.decisionType);
  const policy = evaluateActionRisk(actionType);
  const idempotencyKey = `${String(email._id)}:${actionType}:${decision.decisionType}`;

  const existingAction = await AgentAction.findOne({ idempotencyKey });
  if (existingAction) {
    if (
      existingAction.executionStatus === 'executed' ||
      existingAction.executionStatus === 'rejected' ||
      existingAction.executionStatus === 'pending_approval'
    ) {
      return { action: existingAction.toObject(), deduplicated: true };
    }
  }

  const approvalStatus = policy.requiresApproval ? 'pending_approval' : 'not_required';
  let initialStatus = 'proposed';
  if (decision.status === 'needs_review') {
    initialStatus = 'needs_review';
  } else if (policy.requiresApproval) {
    initialStatus = 'pending_approval';
  }

  const action =
    existingAction ||
    (await AgentAction.create({
      emailId: email._id,
      decisionId: decision._id,
      actionType,
      description: decision.recommendedAction || `Execute ${actionType}`,
      riskLevel: policy.riskLevel,
      requiresApproval: policy.requiresApproval,
      approvalStatus,
      executionStatus: initialStatus,
      idempotencyKey,
    }));

  const validation = validateActionExecution(action, decision);
  if (!validation.allowed) {
    action.executionStatus = validation.status;
    action.errorMessage = validation.reason;
    await action.save();

    await AutomationLog.create({
      action: 'action_proposed',
      status: validation.status === 'rejected' ? 'failed' : 'skipped',
      emailId: email._id,
      details: `${actionType}: ${validation.reason}`,
      metadata: {
        actionId: String(action._id),
        executionStatus: action.executionStatus,
        riskLevel: action.riskLevel,
      },
      executedAt: new Date(),
    });

    return { action: action.toObject(), deduplicated: false };
  }

  return runPermittedAction(action, email, decision);
}

async function runPermittedAction(action, email, decision) {
  const handler = ACTION_REGISTRY[action.actionType];
  if (!handler) {
    action.executionStatus = 'not_implemented';
    action.errorMessage = `Handler for "${action.actionType}" is not implemented.`;
    await action.save();
    return { action: action.toObject(), deduplicated: false };
  }

  action.executionStatus = 'executing';
  await action.save();

  try {
    const result = await handler({ email, decision, action });
    action.executionStatus = 'executed';
    action.result = result;
    action.errorMessage = '';
    action.executedAt = new Date();
    await action.save();

    if (decision.status === 'proposed') {
      decision.status = 'executed';
      await decision.save();
    }

    await AgentMemory.findOneAndUpdate(
      { emailId: email._id },
      {
        $addToSet: { executedActionIds: action._id },
        $set: { lastProcessedAt: new Date() },
      },
      { upsert: true }
    );

    await AutomationLog.create({
      action: 'action_executed',
      status: 'success',
      emailId: email._id,
      details: `Executed "${action.actionType}" (${action.riskLevel} risk)`,
      metadata: {
        actionId: String(action._id),
        actionType: action.actionType,
        result,
      },
      executedAt: new Date(),
    });

    // When a reply draft is created for an email that also has explicit dates/events,
    // persist the follow-up/event record too (without duplicating).
    if (
      action.actionType === 'create_reply_draft' &&
      Array.isArray(decision.detectedDates) &&
      decision.detectedDates.length > 0
    ) {
      await proposeAndExecuteForDecision(decision, {
        requestedActionType: 'create_followup',
      }).catch(() => {});
    }

    return { action: action.toObject(), deduplicated: false };
  } catch (err) {
    action.executionStatus = 'failed';
    action.errorMessage = err?.message || 'Action execution failed';
    await action.save();

    await AutomationLog.create({
      action: 'action_failed',
      status: 'failed',
      emailId: email._id,
      details: `Action "${action.actionType}" failed: ${action.errorMessage}`,
      metadata: { actionId: String(action._id) },
      executedAt: new Date(),
    });

    return { action: action.toObject(), deduplicated: false };
  }
}

/**
 * Explicitly approve an AgentAction. Never marks the action as executed automatically.
 */
export async function approveAgentAction(actionId) {
  if (!mongoose.Types.ObjectId.isValid(actionId)) {
    const err = new Error('Invalid action ID');
    err.statusCode = 400;
    throw err;
  }

  const action = await AgentAction.findById(actionId);
  if (!action) {
    const err = new Error('AgentAction not found');
    err.statusCode = 404;
    throw err;
  }

  if (action.approvalStatus === 'rejected') {
    const err = new Error('Rejected actions cannot be approved');
    err.statusCode = 400;
    throw err;
  }

  action.approvalStatus = 'approved';
  action.approvedAt = new Date();
  if (action.executionStatus !== 'executed') {
    action.executionStatus = 'approved';
  }
  await action.save();

  await AutomationLog.create({
    action: 'action_approved',
    status: 'success',
    emailId: action.emailId,
    details: `Approved action "${action.actionType}" (awaiting execution / not auto-sent)`,
    metadata: { actionId: String(action._id) },
    executedAt: new Date(),
  });

  return AgentAction.findById(action._id)
    .populate('emailId', 'subject from receivedAt category priority')
    .populate('decisionId', 'intent decisionType confidence riskLevel reason')
    .lean();
}

/**
 * Explicitly reject an AgentAction. Rejected actions can never execute.
 */
export async function rejectAgentAction(actionId) {
  if (!mongoose.Types.ObjectId.isValid(actionId)) {
    const err = new Error('Invalid action ID');
    err.statusCode = 400;
    throw err;
  }

  const action = await AgentAction.findById(actionId);
  if (!action) {
    const err = new Error('AgentAction not found');
    err.statusCode = 404;
    throw err;
  }

  action.approvalStatus = 'rejected';
  action.rejectedAt = new Date();
  action.executionStatus = 'rejected';
  await action.save();

  await AutomationLog.create({
    action: 'action_rejected',
    status: 'success',
    emailId: action.emailId,
    details: `Rejected action "${action.actionType}"`,
    metadata: { actionId: String(action._id) },
    executedAt: new Date(),
  });

  return AgentAction.findById(action._id)
    .populate('emailId', 'subject from receivedAt category priority')
    .populate('decisionId', 'intent decisionType confidence riskLevel reason')
    .lean();
}

/**
 * Attempt execution of an already-approved AgentAction (validating permissions first).
 */
export async function executeExistingAgentAction(actionId) {
  if (!mongoose.Types.ObjectId.isValid(actionId)) {
    const err = new Error('Invalid action ID');
    err.statusCode = 400;
    throw err;
  }

  const action = await AgentAction.findById(actionId);
  if (!action) {
    const err = new Error('AgentAction not found');
    err.statusCode = 404;
    throw err;
  }

  if (action.executionStatus === 'executed') {
    return { action: action.toObject(), deduplicated: true };
  }

  const [email, decision] = await Promise.all([
    Email.findById(action.emailId),
    EmailDecision.findById(action.decisionId),
  ]);

  const validation = validateActionExecution(action, decision);
  if (!validation.allowed) {
    action.executionStatus = validation.status;
    action.errorMessage = validation.reason;
    await action.save();
    return { action: action.toObject(), deduplicated: false };
  }

  return runPermittedAction(action, email, decision);
}

/**
 * List AgentAction records with optional filtering and pagination.
 */
export async function listAgentActions({
  executionStatus = '',
  approvalStatus = '',
  riskLevel = '',
  page = 1,
  limit = 30,
} = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 50);

  const filter = {};
  if (executionStatus && executionStatus !== 'All') filter.executionStatus = executionStatus;
  if (approvalStatus && approvalStatus !== 'All') filter.approvalStatus = approvalStatus;
  if (riskLevel && riskLevel !== 'All') filter.riskLevel = riskLevel;

  const [actions, total] = await Promise.all([
    AgentAction.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('emailId', 'subject from receivedAt category priority')
      .populate('decisionId', 'intent decisionType confidence riskLevel reason')
      .lean(),
    AgentAction.countDocuments(filter),
  ]);

  return {
    actions,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}
