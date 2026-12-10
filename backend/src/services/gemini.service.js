import { GoogleGenAI } from '@google/genai';
import env from '../config/env.js';

export const ALLOWED_CATEGORIES = ['Job', 'Personal', 'Promotion', 'Important', 'Other'];
export const ALLOWED_PRIORITIES = ['High', 'Medium', 'Low'];
export const ALLOWED_TONES = ['Professional', 'Friendly', 'Formal', 'Concise'];

/**
 * Create an HTTP-aware error without exposing sensitive details.
 */
function createServiceError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

/**
 * Return an initialized GoogleGenAI client or throw if GEMINI_API_KEY is missing.
 */
function getGeminiClient() {
  const apiKey = env.geminiApiKey?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw createServiceError(
      'Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env.',
      503
    );
  }
  return new GoogleGenAI({ apiKey });
}

function extractGeminiMessage(rawMessage) {
  if (!rawMessage) return '';
  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed?.error?.message) return String(parsed.error.message);
  } catch {
    // Not JSON; use raw message
  }
  return rawMessage;
}

/**
 * Map Google Gen AI SDK errors into clear, actionable HTTP errors without exposing secrets.
 */
function mapGeminiError(err) {
  if (err instanceof SyntaxError) {
    return createServiceError('Gemini returned an invalid JSON response.', 502);
  }

  const rawMessage = String(err?.message || '');
  const cleanDetail = extractGeminiMessage(rawMessage);
  const status = err?.status || err?.statusCode;
  const code = err?.code || err?.cause?.code;

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|invalid api key|permission denied|unauthorized/i.test(cleanDetail)
  ) {
    return createServiceError(
      `Gemini API authentication failed: ${cleanDetail || 'Verify GEMINI_API_KEY in backend/.env.'}`,
      401
    );
  }

  if (
    status === 429 ||
    /RESOURCE_EXHAUSTED|quota|rate limit|too many requests/i.test(cleanDetail)
  ) {
    return createServiceError(
      `Gemini API quota or rate limit exceeded: ${cleanDetail || 'Please try again later.'}`,
      429
    );
  }

  if (
    status === 404 ||
    /NOT_FOUND|not found|not supported|unsupported model|no longer available/i.test(cleanDetail)
  ) {
    return createServiceError(
      `Unsupported or unavailable Gemini model (${env.geminiModel}): ${cleanDetail}`,
      400
    );
  }

  if (
    /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(
      `${code || ''} ${cleanDetail}`
    )
  ) {
    return createServiceError(
      `Network error communicating with Gemini AI service: ${cleanDetail || code}`,
      503
    );
  }

  if (status === 400) {
    return createServiceError(
      `Gemini rejected the request payload: ${cleanDetail || 'Invalid request.'}`,
      400
    );
  }

  return createServiceError(
    cleanDetail
      ? `Gemini AI error: ${cleanDetail}`
      : 'Failed to process request with Gemini AI service.',
    502
  );
}

/**
 * Execute a structured JSON generation call against the configured Gemini model.
 */
async function generateStructuredJson(prompt, responseJsonSchema) {
  const ai = getGeminiClient();

  try {
    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema,
      },
    });

    if (!response?.text) {
      throw createServiceError('Gemini returned an empty response.', 502);
    }

    return JSON.parse(response.text);
  } catch (err) {
    if (err?.statusCode && !err?.status) {
      throw err;
    }
    throw mapGeminiError(err);
  }
}

/**
 * Classify an email into category, priority, reply requirement, sentiment, and reason.
 */
export async function classifyEmail({ subject, body }) {
  const prompt = [
    'You are InboxPilot, an email triage assistant.',
    'Classify the following email accurately.',
    `Allowed categories: ${ALLOWED_CATEGORIES.join(', ')}.`,
    `Allowed priorities: ${ALLOWED_PRIORITIES.join(', ')}.`,
    '',
    `Subject: ${subject}`,
    `Body:\n${body}`,
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      category: {
        type: 'STRING',
        enum: ALLOWED_CATEGORIES,
        description: 'Best matching email category.',
      },
      priority: {
        type: 'STRING',
        enum: ALLOWED_PRIORITIES,
        description: 'Urgency and importance level of the email.',
      },
      requiresReply: {
        type: 'BOOLEAN',
        description: 'Whether the sender expects or needs a response.',
      },
      sentiment: {
        type: 'STRING',
        description: 'Overall tone/sentiment of the email (e.g., Positive, Neutral, Negative, Urgent).',
      },
      reason: {
        type: 'STRING',
        description: 'Concise one-sentence explanation for the classification.',
      },
    },
    required: ['category', 'priority', 'requiresReply', 'sentiment', 'reason'],
  };

  return generateStructuredJson(prompt, schema);
}

/**
 * Summarize an email into a short digest, key points, dates/deadlines, and required actions.
 */
export async function summarizeEmail({ subject, body }) {
  const prompt = [
    'You are InboxPilot, an email summarization assistant.',
    'Extract a concise summary, key points, dates/deadlines, and required actions from the email.',
    'If there are no dates/deadlines or required actions, return an empty array for those fields.',
    '',
    `Subject: ${subject}`,
    `Body:\n${body}`,
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      summary: {
        type: 'STRING',
        description: 'Brief 1-3 sentence summary of the email.',
      },
      importantPoints: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Key takeaways from the email.',
      },
      datesAndDeadlines: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Mentioned dates, meeting times, or deadlines.',
      },
      requiredActions: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Concrete next steps or actions requested from the recipient.',
      },
    },
    required: ['summary', 'importantPoints', 'datesAndDeadlines', 'requiredActions'],
  };

  return generateStructuredJson(prompt, schema);
}

/**
 * Generate a contextual draft reply in the requested tone without sending anything.
 */
export async function generateReply({ subject, body, tone = 'Professional' }) {
  const prompt = [
    'You are InboxPilot, an email drafting assistant.',
    `Write a contextual email reply draft in a ${tone} tone.`,
    'Do not include placeholder brackets unless essential information is missing from the email.',
    '',
    `Original Subject: ${subject}`,
    `Original Body:\n${body}`,
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      subject: {
        type: 'STRING',
        description: 'Suggested reply subject line.',
      },
      tone: {
        type: 'STRING',
        enum: ALLOWED_TONES,
        description: 'Tone used for the draft.',
      },
      draft: {
        type: 'STRING',
        description: 'Full email reply draft body.',
      },
    },
    required: ['subject', 'tone', 'draft'],
  };

  return generateStructuredJson(prompt, schema);
}
