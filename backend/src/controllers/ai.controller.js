import {
  classifyEmail,
  summarizeEmail,
  generateReply,
} from '../services/gemini.service.js';
import { getActiveAccountDisplayName } from '../services/googleAuth.service.js';

/**
 * Handle POST /api/ai/classify
 */
export async function handleClassifyEmail(req, res, next) {
  try {
    const { subject, body } = req.validatedEmail;
    const result = await classifyEmail({ subject, body });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * Handle POST /api/ai/summarize
 */
export async function handleSummarizeEmail(req, res, next) {
  try {
    const { subject, body } = req.validatedEmail;
    const result = await summarizeEmail({ subject, body });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * Handle POST /api/ai/generate-reply
 */
export async function handleGenerateReply(req, res, next) {
  try {
    const { subject, body, tone } = req.validatedEmail;
    const senderName = await getActiveAccountDisplayName().catch(() => '');
    const result = await generateReply({ subject, body, tone, senderName });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
