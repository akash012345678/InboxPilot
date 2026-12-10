import crypto from 'node:crypto';
import { google } from 'googleapis';
import env from '../config/env.js';
import { ConnectedAccount } from '../models/index.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';

export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const GOOGLE_PROFILE_SCOPE = 'https://www.googleapis.com/auth/userinfo.profile';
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
    scope: [GMAIL_READONLY_SCOPE, GMAIL_SEND_SCOPE, GOOGLE_PROFILE_SCOPE],
    state,
    include_granted_scopes: true,
  });

  return { url, state };
}

function extractDisplayNameFromHeader(headerValue = '', targetEmail = '') {
  if (!headerValue || !targetEmail) return '';
  const escaped = targetEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = headerValue.match(new RegExp(`"?([^"<]+?)"?\\s*<\\s*${escaped}\\s*>`, 'i'));
  if (!match?.[1]) return '';
  const name = match[1].trim();
  if (!name || name.toLowerCase() === targetEmail.toLowerCase()) return '';
  return name;
}

/**
 * Resolve and persist the connected Gmail account owner's display name using gmail.readonly
 * without guessing from the email address or requesting extra OAuth scopes.
 */
export async function resolveConnectedAccountDisplayName(accountDoc, oauth2Client = null) {
  if (!accountDoc) return '';
  if (accountDoc.displayName?.trim()) return accountDoc.displayName.trim();

  let client = oauth2Client;
  let account = accountDoc;
  if (!client) {
    try {
      const auth = await getAuthenticatedGmailClient(accountDoc);
      client = auth.oauth2Client;
      account = auth.account;
    } catch {
      return '';
    }
  }

  let discoveredName = '';
  try {
    const oauth2 = google.oauth2({ version: 'v2', auth: client });
    const userInfo = await oauth2.userinfo.get();
    if (userInfo?.data?.name?.trim()) {
      discoveredName = userInfo.data.name.trim();
    }
  } catch {
    // Token may only have gmail.readonly; fall back to Gmail message headers
  }

  if (!discoveredName) {
    try {
      const gmail = google.gmail({ version: 'v1', auth: client });
    const sentRes = await gmail.users.messages.list({
      userId: 'me',
      q: 'in:sent',
      maxResults: 5,
    });
    for (const ref of sentRes?.data?.messages || []) {
      const msg = await gmail.users.messages.get({
        userId: 'me',
        id: ref.id,
        format: 'metadata',
        metadataHeaders: ['From'],
      });
      const fromHeader =
        msg?.data?.payload?.headers?.find((h) => h.name?.toLowerCase() === 'from')?.value || '';
      discoveredName = extractDisplayNameFromHeader(fromHeader, account.emailAddress);
      if (discoveredName) break;
    }

    if (!discoveredName) {
      const toRes = await gmail.users.messages.list({
        userId: 'me',
        q: `to:${account.emailAddress}`,
        maxResults: 5,
      });
      for (const ref of toRes?.data?.messages || []) {
        const msg = await gmail.users.messages.get({
          userId: 'me',
          id: ref.id,
          format: 'metadata',
          metadataHeaders: ['To'],
        });
        const toHeader =
          msg?.data?.payload?.headers?.find((h) => h.name?.toLowerCase() === 'to')?.value || '';
        discoveredName = extractDisplayNameFromHeader(toHeader, account.emailAddress);
        if (discoveredName) break;
      }
    }
    } catch {
      // Non-fatal: omit display name if Gmail metadata lookup fails
    }
  }

  if (discoveredName && account._id) {
    await ConnectedAccount.updateOne(
      { _id: account._id },
      { $set: { displayName: discoveredName } }
    ).catch(() => {});
    account.displayName = discoveredName;
  }

  return discoveredName;
}

/**
 * Get the active connected Gmail account's display name (supports multiple stored accounts).
 */
export async function getActiveAccountDisplayName(accountDoc = null) {
  const account =
    accountDoc ||
    (await ConnectedAccount.findOne({ provider: 'google', status: 'connected' }).sort({
      connectedAt: -1,
    }));
  if (!account) return '';
  return resolveConnectedAccountDisplayName(account);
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
  const grantedScopes = typeof tokens.scope === 'string'
    ? tokens.scope.split(/\s+/).filter(Boolean)
    : [];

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
        grantedScopes,
        connectedAt: new Date(),
        status: 'connected',
      },
    },
    { upsert: true, new: true }
  );

  await resolveConnectedAccountDisplayName(account, oauth2Client).catch(() => '');

  return {
    emailAddress: account.emailAddress,
    displayName: account.displayName || '',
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
    .sort({ connectedAt: -1 })
    .select('emailAddress displayName provider grantedScopes connectedAt lastSyncedAt status')
    .lean();

  return {
    connected: Boolean(account),
    account: account
      ? {
          ...account,
          hasSendScope: Array.isArray(account.grantedScopes)
            ? account.grantedScopes.includes(GMAIL_SEND_SCOPE)
            : false,
        }
      : null,
  };
}

/**
 * Return an authenticated OAuth2Client for the active Gmail account, refreshing if needed.
 */
export async function getAuthenticatedGmailClient(accountDoc = null) {
  const account =
    accountDoc ||
    (await ConnectedAccount.findOne({ provider: 'google', status: 'connected' }));

  if (!account || account.status !== 'connected' || !account.encryptedAccessToken) {
    const err = new Error('No connected Gmail account found. Please connect Gmail.');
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

    const tokenUpdates = {};
    if (credentials?.access_token) {
      tokenUpdates.encryptedAccessToken = encryptToken(credentials.access_token);
    }
    if (credentials?.refresh_token) {
      tokenUpdates.encryptedRefreshToken = encryptToken(credentials.refresh_token);
    }
    if (credentials?.expiry_date) {
      tokenUpdates.tokenExpiry = new Date(credentials.expiry_date);
    }
    if (Object.keys(tokenUpdates).length > 0) {
      await ConnectedAccount.updateOne({ _id: account._id }, { $set: tokenUpdates });
    }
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
      : account.encryptedAccessToken
        ? decryptToken(account.encryptedAccessToken)
        : '';
    if (tokenToRevoke) {
      await oauth2Client.revokeToken(tokenToRevoke);
    }
  } catch {
    // Token may already be expired or revoked remotely; proceed with local cleanup
  }

  await ConnectedAccount.updateOne(
    { _id: account._id },
    {
      $set: { status: 'disconnected', tokenExpiry: null },
      $unset: { encryptedAccessToken: '', encryptedRefreshToken: '' },
    }
  );

  return {
    disconnected: true,
    emailAddress: account.emailAddress,
  };
}
