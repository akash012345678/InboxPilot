import { ConnectedAccount } from '../models/index.js';

/**
 * Ensure an active Gmail account is connected before accessing protected Gmail endpoints.
 */
export async function requireGmailAuth(req, res, next) {
  try {
    const account = await ConnectedAccount.findOne({
      provider: 'google',
      status: 'connected',
    });

    if (!account) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Gmail account is not connected. Please connect Gmail first.',
      });
    }

    req.connectedAccount = account;
    return next();
  } catch (error) {
    return next(error);
  }
}
