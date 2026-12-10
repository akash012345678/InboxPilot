import env from '../config/env.js';
import { isDbConnected } from '../config/db.js';
import { ConnectedAccount, Email } from '../models/index.js';

/**
 * Return API health and environment readiness metadata without exposing secrets.
 */
export async function getHealth(req, res) {
  const aiConfigured = Boolean(
    env.geminiApiKey?.trim() && env.geminiApiKey.trim() !== 'your_gemini_api_key_here'
  );
  const dbConnected = isDbConnected();

  let gmailConnected = false;
  let gmailEmail = null;
  let lastSyncedAt = null;
  let totalSyncedEmails = 0;

  if (dbConnected) {
    try {
      const [account, emailCount] = await Promise.all([
        ConnectedAccount.findOne({ provider: 'google', status: 'connected' })
          .select('emailAddress lastSyncedAt')
          .lean(),
        Email.countDocuments(),
      ]);
      gmailConnected = Boolean(account);
      gmailEmail = account?.emailAddress || null;
      lastSyncedAt = account?.lastSyncedAt || null;
      totalSyncedEmails = emailCount;
    } catch {
      // Keep health endpoint resilient even if a query fails transiently
    }
  }

  res.status(200).json({
    status: 'ok',
    service: 'inboxpilot-backend',
    dbConnected,
    aiConfigured,
    aiModel: env.geminiModel,
    gmailConnected,
    gmailEmail,
    totalSyncedEmails,
    lastSyncedAt,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
}
