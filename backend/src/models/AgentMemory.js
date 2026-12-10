import mongoose from 'mongoose';

const decisionHistoryEntrySchema = new mongoose.Schema(
  {
    decisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmailDecision',
      required: true,
    },
    intent: { type: String, default: 'Other' },
    decisionType: { type: String, default: 'pending_analysis' },
    confidence: { type: Number, default: 0 },
    status: { type: String, default: 'proposed' },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const agentMemorySchema = new mongoose.Schema(
  {
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      unique: true,
      index: true,
    },
    sender: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    intent: {
      type: String,
      default: 'Other',
      trim: true,
    },
    importantFacts: {
      type: [String],
      default: [],
    },
    decisionHistory: {
      type: [decisionHistoryEntrySchema],
      default: [],
    },
    executedActionIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AgentAction',
      },
    ],
    lastProcessedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'agentmemories',
  }
);

const AgentMemory =
  mongoose.models.AgentMemory || mongoose.model('AgentMemory', agentMemorySchema);

export default AgentMemory;
