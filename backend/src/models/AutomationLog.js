import mongoose from 'mongoose';

const automationLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed', 'skipped'],
      default: 'success',
      index: true,
    },
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      default: null,
      index: true,
    },
    details: {
      type: String,
      default: '',
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    executedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'automationlogs',
  }
);

automationLogSchema.index({ status: 1, executedAt: -1 });

const AutomationLog =
  mongoose.models.AutomationLog || mongoose.model('AutomationLog', automationLogSchema);

export default AutomationLog;
