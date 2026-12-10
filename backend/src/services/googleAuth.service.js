import crypto from 'node:crypto';
import { google } from 'googleapis';
import env from '../config/env.js';
import { ConnectedAccount } from '../models/index.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';

const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const STATE_TTL_MS = 10 * 60 * 1000;
const pendingStates = new Map();

function pruneExpiredStates() {
  const now = Date.now();
  for (const [key, createdAt] of pendingStates.entries()) {
    if (now - createdAt > STATE_TTL_MS) {
      pendingStates.delete(key);
    }
  }
}

function createOAuth2Client() {
  if (!env.googleClientId || !env.googleClientSecret || !env.googleRedirectUri) {
    throw new Error('Google OAuth credentials are not fully configured in backend/.env');
  }
  return new google.auth.OAuth2(
    env.googleClientId,
    env.googleClientSecret,
    env.googleRedirectUri
  );
}

/**
 * Generate a Google OAuth 2.0 authorization URL with CSRF state protection.
 */
export function generateGoogleAuthUrl() {
  pruneExpiredStates();
  const oauth2Client = createOAuth2Client();
  const state = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, Date.now());

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [GMAIL_READONLY_SCOPE],
    state,
    include_granted_scopes: true,
  });

  return { url, state };
}

/**
 * Validate OAuth state, exchange authorization code for tokens, and persist encrypted tokens.
 */
export async function handleGoogleOAuthCallback({ code, state, error }) {
  if (error) {
    throw new Error(`Google authorization denied: ${error}`);
  }

  if (!state || !pendingStates.has(state)) {
    throw new Error('Invalid or expired OAuth state parameter');
  }

  const createdAt = pendingStates.get(state);
  pendingStates.delete(state);
  if (Date.now() - createdAt > STATE_TTL_MS) {
    throw new Error('OAuth state has expired. Please try connecting again.');
  }

  if (!code) {
    throw new Error('Authorization code missing from Google callback');
  }

  const oauth2Client = createOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);

  if (!tokens?.access_token) {
    throw new Error('Google did not return an access token');
  }

  oauth2Client.setCredentials(tokens);

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  const profile = await gmail.users.getProfile({ userId: 'me' });
  const emailAddress = profile?.data?.emailAddress?.toLowerCase();

  if (!emailAddress) {
    throw new Error('Unable to identify connected Gmail address');
  }

  const existing = await ConnectedAccount.findOne({ provider: 'google', emailAddress });
  const encryptedAccessToken = encryptToken(tokens.access_token);
  const encryptedRefreshToken = tokens.refresh_token
    ? encryptToken(tokens.refresh_token)
    : existing?.encryptedRefreshToken || '';

  const tokenExpiry = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

  // Disconnect any other previously active Google account so one active inbox is tracked
  await ConnectedAccount.updateMany(
    { provider: 'google', emailAddress: { $ne: emailAddress }, status: 'connected' },
    { $set: { status: 'disconnected' } }
  );

  const account = await ConnectedAccount.findOneAndUpdate(
    { provider: 'google', emailAddress },
    {
      $set: {
        emailAddress,
        provider: 'google',
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiry,
        connectedAt: new Date(),
        status: 'connected',
      },
    },
    { upsert: true, new: true }
  );

  return {
    emailAddress: account.emailAddress,
    provider: account.provider,
    connectedAt: account.connectedAt,
    status: account.status,
  };
}

/**
 * Return safe connection status metadata without exposing OAuth tokens.
 */
export async function getGoogleAuthStatus() {
  const account = await ConnectedAccount.findOne({
    provider: 'google',
    status: 'connected',
  })
    .select('emailAddress provider connectedAt lastSyncedAt status')
    .lean();

  return {
    connected: Boolean(account),
    account: account || null,
  };
}

/**
 * Return an authenticated OAuth2Client for the active Gmail account, refreshing if needed.
 */
export async function getAuthenticatedGmailClient(accountDoc = null) {
  const account =
    accountDoc ||
    (await ConnectedAccount.findOne({ provider: 'google', status: 'connected' }));

  if (!account || account.status !== 'connected') {
    const err = new Error('No connected Gmail account found');
    err.statusCode = 401;
    throw err;
  }

  const accessToken = decryptToken(account.encryptedAccessToken);
  const refreshToken = account.encryptedRefreshToken
    ? decryptToken(account.encryptedRefreshToken)
    : '';

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken || undefined,
    expiry_date: account.tokenExpiry ? account.tokenExpiry.getTime() : undefined,
  });

  const isExpired =
    account.tokenExpiry && account.tokenExpiry.getTime() - Date.now() < 60 * 1000;

  if (isExpired && refreshToken) {
    const { credentials } = await oauth2Client.refreshAccessToken();
    oauth2Client.setCredentials(credentials);

    account.encryptedAccessToken = encryptToken(credentials.access_token);
    if (credentials.refresh_token) {
      account.encryptedRefreshToken = encryptToken(credentials.refresh_token);
    }
    account.tokenExpiry = credentials.expiry_date
      ? new Date(credentials.expiry_date)
      : account.tokenExpiry;
    await account.save();
  }

  return { oauth2Client, account };
}

/**
 * Revoke Google OAuth tokens and mark the connected account as disconnected.
 */
export async function disconnectGoogleAccount() {
  const account = await ConnectedAccount.findOne({
    provider: 'google',
    status: 'connected',
  });

  if (!account) {
    return { disconnected: false, message: 'No active Gmail account connected' };
  }

  const oauth2Client = createOAuth2Client();
  try {
    const tokenToRevoke = account.encryptedRefreshToken
      ? decryptToken(account.encryptedRefreshToken)
      : decryptToken(account.encryptedAccessToken);
    if (tokenToRevoke) {
      await oauth2Client.revokeToken(tokenToRevoke);
    }
  } catch {
    // Token may already be expired or revoked remotely; proceed with local cleanup
  }

  account.status = 'disconnected';
  account.encryptedAccessToken = '';
  account.encryptedRefreshToken = '';
  account.tokenExpiry = null;
  await account.save();

  return {
    disconnected: true,
    emailAddress: account.emailAddress,
  };
}
