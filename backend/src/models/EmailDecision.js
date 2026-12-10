import mongoose from 'mongoose';

export const SUPPORTED_INTENTS = [
  'interview_schedule',
  'Job opportunity',
  'Interview invitation',
  'Registration/application',
  'Meeting invitation',
  'Deadline notification',
  'Payment notification',
  'Document request',
  'Personal communication',
  'Promotional email',
  'Newsletter',
  'General information',
  'Other',
];

export const SUPPORTED_DECISION_TYPES = [
  'reply_required',
  'deadline_tracking',
  'event_tracking',
  'registration_or_application',
  'document_or_information_request',
  'information_review',
  'no_action_required',
  'pending_analysis',
];

export const DECISION_STATUSES = [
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

const detectedDateSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, trim: true },
    time: { type: String, default: '', trim: true },
    dateType: {
      type: String,
      enum: ['deadline', 'interview', 'meeting', 'appointment', 'event'],
      default: 'event',
    },
    eventType: {
      type: String,
      enum: ['interview', 'meeting', 'examination', 'appointment', 'deadline', 'event'],
      default: 'event',
    },
    eventTitle: { type: String, default: '', trim: true },
    action: { type: String, required: true, trim: true },
    sourceContext: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const emailDecisionSchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      unique: true,
      index: true,
    },
    intent: {
      type: String,
      enum: SUPPORTED_INTENTS,
      default: 'Other',
      index: true,
    },
    decisionType: {
      type: String,
      enum: SUPPORTED_DECISION_TYPES,
      default: 'pending_analysis',
      index: true,
    },
    requiresAction: {
      type: Boolean,
      default: false,
    },
    recommendedAction: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    importantInformation: {
      type: [String],
      default: [],
    },
    detectedDates: {
      type: [detectedDateSchema],
      default: [],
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
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.5,
    },
    status: {
      type: String,
      enum: DECISION_STATUSES,
      default: 'proposed',
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'emaildecisions',
  }
);

emailDecisionSchema.index({ decisionType: 1, status: 1, updatedAt: -1 });

const EmailDecision =
  mongoose.models.EmailDecision || mongoose.model('EmailDecision', emailDecisionSchema);

export default EmailDecision;
