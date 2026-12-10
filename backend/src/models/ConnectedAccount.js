import mongoose from 'mongoose';

const connectedAccountSchema = new mongoose.Schema(
  {
    emailAddress: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    displayName: {
      type: String,
      default: '',
      trim: true,
    },
    provider: {
      type: String,
      enum: ['google'],
      default: 'google',
      required: true,
    },
    encryptedAccessToken: {
      type: String,
      required: true,
    },
    encryptedRefreshToken: {
      type: String,
      default: '',
    },
    tokenExpiry: {
      type: Date,
      default: null,
    },
    connectedAt: {
      type: Date,
      default: Date.now,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    grantedScopes: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['connected', 'disconnected', 'error'],
      default: 'connected',
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'connectedaccounts',
  }
);

connectedAccountSchema.index({ provider: 1, emailAddress: 1 }, { unique: true });

const ConnectedAccount =
  mongoose.models.ConnectedAccount ||
  mongoose.model('ConnectedAccount', connectedAccountSchema);

export default ConnectedAccount;
