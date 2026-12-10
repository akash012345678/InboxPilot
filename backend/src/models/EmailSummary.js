import mongoose from 'mongoose';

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
    requiredActions: {
      type: [String],
      default: [],
    },
    model: {
      type: String,
      default: 'gemini-2.5-flash',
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
