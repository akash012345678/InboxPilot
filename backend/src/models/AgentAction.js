import mongoose from 'mongoose';

export const ACTION_TYPES = [
  'create_followup',
  'create_reply_draft',
  'mark_for_review',
  'record_information',
  'no_action',
  'change_labels',
  'archive_email',
  'send_email',
  'forward_email',
  'delete_email',
];

export const ACTION_EXECUTION_STATUSES = [
  'proposed',
  'pending_approval',
  'approved',
  'rejected',
  'executing',
  'executed',
  'failed',
  'needs_review',
  'not_implemented',
];

const agentActionSchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      index: true,
    },
    decisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmailDecision',
      required: true,
      index: true,
    },
    actionType: {
      type: String,
      enum: ACTION_TYPES,
      required: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    riskLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'low',
      index: true,
    },
    requiresApproval: {
      type: Boolean,
      default: false,
    },
    approvalStatus: {
      type: String,
      enum: ['not_required', 'pending_approval', 'approved', 'rejected'],
      default: 'not_required',
      index: true,
    },
    executionStatus: {
      type: String,
      enum: ACTION_EXECUTION_STATUSES,
      default: 'proposed',
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    errorMessage: {
      type: String,
      default: '',
      trim: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    executedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'agentactions',
  }
);

agentActionSchema.index({ emailId: 1, actionType: 1, createdAt: -1 });
agentActionSchema.index({ approvalStatus: 1, executionStatus: 1 });

const AgentAction =
  mongoose.models.AgentAction || mongoose.model('AgentAction', agentActionSchema);

export default AgentAction;
