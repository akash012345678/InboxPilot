import mongoose from 'mongoose';

const replyDraftSchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      index: true,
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
      enum: ['draft', 'approved', 'sent', 'discarded'],
      default: 'draft',
      index: true,
    },
    model: {
      type: String,
      default: 'gemini-2.5-flash',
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
