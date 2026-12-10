import mongoose from 'mongoose';

const extractedFollowupSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      trim: true,
    },
    dateType: {
      type: String,
      enum: ['deadline', 'interview', 'meeting', 'appointment', 'event'],
      default: 'event',
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    sourceContext: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: false }
);

const emailSummarySchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      index: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    importantPoints: {
      type: [String],
      default: [],
    },
    datesAndDeadlines: {
      type: [String],
      default: [],
    },
    followups: {
      type: [extractedFollowupSchema],
      default: [],
    },
    requiredActions: {
      type: [String],
      default: [],
    },
    model: {
      type: String,
      default: 'gemini-3.5-flash-lite',
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'emailsummaries',
  }
);

emailSummarySchema.index({ emailId: 1, createdAt: -1 });

const EmailSummary =
  mongoose.models.EmailSummary || mongoose.model('EmailSummary', emailSummarySchema);

export default EmailSummary;
