import mongoose from 'mongoose';

const replyDraftSchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      index: true,
    },
    connectedAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConnectedAccount',
      default: null,
    },
    connectedAccountEmail: {
      type: String,
      default: '',
      trim: true,
    },
    recipient: {
      type: String,
      default: '',
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    tone: {
      type: String,
      enum: ['Professional', 'Friendly', 'Formal', 'Concise'],
      default: 'Professional',
    },
    draft: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending_approval', 'draft', 'approved', 'sent', 'discarded'],
      default: 'pending_approval',
      index: true,
    },
    model: {
      type: String,
      default: 'gemini-3.5-flash-lite',
      trim: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    sentMessageId: {
      type: String,
      default: '',
      trim: true,
    },
    sentThreadId: {
      type: String,
      default: '',
      trim: true,
    },
    sentTo: {
      type: String,
      default: '',
      trim: true,
    },
    sendInProgress: {
      type: Boolean,
      default: false,
    },
    sendError: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'replydrafts',
  }
);

replyDraftSchema.index({ emailId: 1, status: 1, createdAt: -1 });

const ReplyDraft = mongoose.models.ReplyDraft || mongoose.model('ReplyDraft', replyDraftSchema);

export default ReplyDraft;
