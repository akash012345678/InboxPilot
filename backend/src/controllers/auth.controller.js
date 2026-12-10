import env from '../config/env.js';
import {
  generateGoogleAuthUrl,
  handleGoogleOAuthCallback,
  getGoogleAuthStatus,
  disconnectGoogleAccount,
} from '../services/googleAuth.service.js';

/**
 * Redirect the user to Google's OAuth 2.0 consent screen.
 */
export function startGoogleAuth(req, res, next) {
  try {
    const { url } = generateGoogleAuthUrl();
    return res.redirect(url);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handle Google OAuth 2.0 callback, persist encrypted tokens, and redirect to frontend.
 */
export async function googleAuthCallback(req, res) {
  const frontendUrl = env.clientOrigin.replace(/\/+$/, '');
  const { code, state, error } = req.query;

  try {
    const account = await handleGoogleOAuthCallback({
      code: typeof code === 'string' ? code : '',
      state: typeof state === 'string' ? state : '',
      error: typeof error === 'string' ? error : '',
    });

    const params = new URLSearchParams({
      gmail: 'connected',
      email: account.emailAddress,
    });
    return res.redirect(`${frontendUrl}/?${params.toString()}`);
  } catch (err) {
    const params = new URLSearchParams({
      gmail: 'error',
      message: err.message || 'Google authentication failed',
    });
    return res.redirect(`${frontendUrl}/?${params.toString()}`);
  }
}

/**
 * Return current Gmail connection status without exposing tokens.
 */
export async function getAuthStatus(req, res, next) {
  try {
    const status = await getGoogleAuthStatus();
    return res.status(200).json(status);
  } catch (error) {
    return next(error);
  }
}

/**
 * Disconnect the active Gmail account and revoke OAuth tokens.
 */
export async function disconnectAuth(req, res, next) {
  try {
    const result = await disconnectGoogleAccount();
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
