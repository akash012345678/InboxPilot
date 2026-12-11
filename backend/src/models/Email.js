import mongoose from 'mongoose';

const emailSchema = new mongoose.Schema(
  {
    gmailMessageId: {
      type: String,
      trim: true,
      index: { unique: true, sparse: true },
    },
    threadId: {
      type: String,
      trim: true,
      index: true,
    },
    from: {
      type: String,
      required: true,
      trim: true,
    },
    replyTo: {
      type: String,
      default: '',
      trim: true,
    },
    to: {
      type: [String],
      default: [],
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    category: {
      type: String,
      enum: ['Job', 'Personal', 'Promotion', 'Important', 'Other'],
      default: 'Other',
      index: true,
    },
    priority: {
      type: String,
      enum: ['High', 'Medium', 'Low'],
      default: 'Medium',
      index: true,
    },
    requiresReply: {
      type: Boolean,
      default: false,
    },
    replySent: {
      type: Boolean,
      default: false,
    },
    replySentAt: {
      type: Date,
      default: null,
    },
    lastSentMessageId: {
      type: String,
      default: '',
      trim: true,
    },
    sentiment: {
      type: String,
      default: 'Neutral',
      trim: true,
    },
    classificationReason: {
      type: String,
      default: '',
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    labels: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'emails',
  }
);

emailSchema.index({ category: 1, priority: 1, receivedAt: -1 });

const Email = mongoose.models.Email || mongoose.model('Email', emailSchema);

export default Email;
