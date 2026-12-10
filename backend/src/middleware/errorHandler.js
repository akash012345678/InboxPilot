import env from '../config/env.js';

/**
 * Centralized Express error-handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  const payload = {
    status: 'error',
    message,
  };

  if (env.nodeEnv === 'development' && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}
