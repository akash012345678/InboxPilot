import { ALLOWED_TONES } from '../services/gemini.service.js';

const MAX_SUBJECT_LENGTH = 300;
const MAX_BODY_LENGTH = 20000;

/**
 * Validate shared subject and body fields on AI email requests.
 */
function parseBaseEmailInput(bodyPayload) {
  const errors = [];

  if (!bodyPayload || typeof bodyPayload !== 'object' || Array.isArray(bodyPayload)) {
    return { errors: ['Request body must be a JSON object.'], subject: '', body: '' };
  }

  const rawSubject = bodyPayload.subject;
  const rawBody = bodyPayload.body;

  if (typeof rawSubject !== 'string' || rawSubject.trim().length === 0) {
    errors.push('Field "subject" is required and must be a non-empty string.');
  } else if (rawSubject.trim().length > MAX_SUBJECT_LENGTH) {
    errors.push(`Field "subject" must not exceed ${MAX_SUBJECT_LENGTH} characters.`);
  }

  if (typeof rawBody !== 'string' || rawBody.trim().length === 0) {
    errors.push('Field "body" is required and must be a non-empty string.');
  } else if (rawBody.trim().length > MAX_BODY_LENGTH) {
    errors.push(`Field "body" must not exceed ${MAX_BODY_LENGTH} characters.`);
  }

  return {
    errors,
    subject: typeof rawSubject === 'string' ? rawSubject.trim() : '',
    body: typeof rawBody === 'string' ? rawBody.trim() : '',
  };
}

/**
 * Validate classification and summarization payloads.
 */
export function validateEmailPayload(req, res, next) {
  const { errors, subject, body } = parseBaseEmailInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid request payload.',
      details: errors,
    });
  }

  req.validatedEmail = { subject, body };
  return next();
}

/**
 * Validate smart reply generation payloads including optional tone.
 */
export function validateReplyPayload(req, res, next) {
  const { errors, subject, body } = parseBaseEmailInput(req.body);
  const rawTone = req.body?.tone;
  const tone = rawTone === undefined || rawTone === '' ? 'Professional' : rawTone;

  if (typeof tone !== 'string' || !ALLOWED_TONES.includes(tone)) {
    errors.push(`Field "tone" must be one of: ${ALLOWED_TONES.join(', ')}.`);
  }

  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid request payload.',
      details: errors,
    });
  }

  req.validatedEmail = { subject, body, tone };
  return next();
}
