import mongoose from 'mongoose';
import {
  Email,
  EmailSummary,
  EmailDecision,
  AgentMemory,
  AutomationLog,
} from '../models/index.js';
import {
  SUPPORTED_INTENTS,
  SUPPORTED_DECISION_TYPES,
} from '../models/EmailDecision.js';
import { understandAndDecideEmail } from './gemini.service.js';
import { evaluateActionRisk } from './permission.service.js';
import { normalizeAndDeduplicateFollowups } from '../utils/dateValidation.js';

const LOW_CONFIDENCE_THRESHOLD = 0.7;

/**
 * Map a decisionType to its default internal AgentAction type.
 */
export function mapDecisionToActionType(decisionType) {
  switch (decisionType) {
    case 'reply_required':
    case 'document_or_information_request':
      return 'create_reply_draft';
    case 'deadline_tracking':
    case 'event_tracking':
    case 'registration_or_application':
      return 'create_followup';
    case 'information_review':
      return 'record_information';
    case 'no_action_required':
      return 'no_action';
    case 'pending_analysis':
    default:
      return 'mark_for_review';
  }
}

function resolveEmailQuery(id) {
  return mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { gmailMessageId: id };
}

function clampConfidence(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return 0.5;
  return Math.min(Math.max(num, 0), 1);
}

/**
 * Call Gemini understanding with bounded retry (max 1 retry) for transient 502/503/429 errors.
 */
async function understandWithBoundedRetry(payload) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await understandAndDecideEmail(payload);
    } catch (err) {
      lastErr = err;
      const transient = [429, 502, 503].includes(err?.statusCode);
      if (!transient || attempt === 2) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
    }
  }
  throw lastErr;
}

/**
 * Generate, validate, and persist a structured EmailDecision and update AgentMemory.
 */
export async function generateAndSaveDecision(
  id,
  { precomputedUnderstanding = null } = {}
) {
  const email = await Email.findOne(resolveEmailQuery(id));
  if (!email) {
    const err = new Error('Email not found');
    err.statusCode = 404;
    throw err;
  }

  const latestSummary = await EmailSummary.findOne({ emailId: email._id })
    .sort({ createdAt: -1 })
    .lean();

  const understanding =
    precomputedUnderstanding ||
    (await understandWithBoundedRetry({
      subject: email.subject,
      from: email.from,
      body: email.body.slice(0, 8000),
      receivedAt: email.receivedAt || new Date(),
    }));

  const intent = SUPPORTED_INTENTS.includes(understanding?.intent)
    ? understanding.intent
    : 'Other';
  let decisionType = SUPPORTED_DECISION_TYPES.includes(understanding?.decisionType)
    ? understanding.decisionType
    : 'information_review';

  const confidence = clampConfidence(understanding?.confidence);
  const detectedDates = normalizeAndDeduplicateFollowups(
    email._id,
    understanding?.detectedDates || [],
    { onlyUpcoming: true, referenceDate: email.receivedAt || new Date() }
  );

  // "No reply required" must never suppress detected upcoming events or deadlines
  if (
    detectedDates.length > 0 &&
    (decisionType === 'no_action_required' || decisionType === 'information_review')
  ) {
    const hasDeadline = detectedDates.some(
      (d) => d.dateType === 'deadline' || d.eventType === 'deadline'
    );
    decisionType = hasDeadline ? 'deadline_tracking' : 'event_tracking';
  }

  const importantInformation = Array.isArray(understanding?.importantInformation)
    ? understanding.importantInformation.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const primaryActionType = mapDecisionToActionType(decisionType);
  const riskEval = evaluateActionRisk(primaryActionType);

  let status = 'proposed';
  if (confidence < LOW_CONFIDENCE_THRESHOLD) {
    status = 'needs_review';
  } else if (riskEval.requiresApproval) {
    status = 'pending_approval';
  }

  const requiresAction = decisionType !== 'no_action_required' && decisionType !== 'pending_analysis';

  const decision = await EmailDecision.findOneAndUpdate(
    { emailId: email._id },
    {
      $set: {
        emailId: email._id,
        intent,
        decisionType,
        requiresAction,
        recommendedAction:
          String(understanding?.recommendedAction || '').trim() ||
          latestSummary?.requiredActions?.[0] ||
          'Review email context',
        reason: String(understanding?.reason || '').trim() || 'Analyzed by Gemini AI',
        importantInformation,
        detectedDates,
        riskLevel: riskEval.riskLevel,
        requiresApproval: riskEval.requiresApproval,
        confidence,
        status,
      },
    },
    { upsert: true, new: true }
  );

  const hasUpcomingInterview = detectedDates.some(
    (d) => d.eventType === 'interview' || d.dateType === 'interview'
  );

  // Sync Email classification fields from validated understanding
  email.category = understanding?.category || email.category || 'Other';
  email.priority = hasUpcomingInterview
    ? 'High'
    : understanding?.priority || email.priority || 'Medium';
  email.requiresReply = Boolean(understanding?.requiresReply);
  email.sentiment = understanding?.sentiment || email.sentiment || 'Neutral';
  email.classificationReason = decision.reason;
  await email.save();

  // Update AgentMemory (one record per email, preserving decisionHistory)
  const existingMemory = await AgentMemory.findOne({ emailId: email._id }).lean();
  const mergedFacts = Array.from(
    new Set([...(existingMemory?.importantFacts || []), ...importantInformation])
  ).slice(0, 20);

  await AgentMemory.findOneAndUpdate(
    { emailId: email._id },
    {
      $set: {
        emailId: email._id,
        sender: email.from,
        intent,
        importantFacts: mergedFacts,
        lastProcessedAt: new Date(),
      },
      $push: {
        decisionHistory: {
          $each: [
            {
              decisionId: decision._id,
              intent,
              decisionType,
              confidence,
              status,
              recordedAt: new Date(),
            },
          ],
          $slice: -10,
        },
      },
    },
    { upsert: true, new: true }
  );

  await AutomationLog.create({
    action: 'decision_generated',
    status: 'success',
    emailId: email._id,
    details: `Decision "${decisionType}" (${intent}, confidence ${(confidence * 100).toFixed(0)}%)`,
    metadata: {
      decisionId: String(decision._id),
      decisionType,
      intent,
      confidence,
      decisionStatus: status,
    },
    executedAt: new Date(),
  });

  return decision.toObject();
}

/**
 * List EmailDecision records with filtering and pagination.
 */
export async function listDecisions({
  decisionType = '',
  status = '',
  riskLevel = '',
  page = 1,
  limit = 20,
} = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);

  const filter = {};
  if (decisionType && decisionType !== 'All') filter.decisionType = decisionType;
  if (status && status !== 'All') filter.status = status;
  if (riskLevel && riskLevel !== 'All') filter.riskLevel = riskLevel;

  const [decisions, total] = await Promise.all([
    EmailDecision.find(filter)
      .sort({ updatedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('emailId', 'subject from receivedAt category priority requiresReply')
      .lean(),
    EmailDecision.countDocuments(filter),
  ]);

  return {
    decisions,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

/**
 * Retrieve AgentMemory records with email context.
 */
export async function listAgentMemory(limit = 30) {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  return AgentMemory.find()
    .sort({ lastProcessedAt: -1 })
    .limit(safeLimit)
    .populate('emailId', 'subject from receivedAt category priority')
    .populate('executedActionIds', 'actionType executionStatus executedAt')
    .lean();
}
