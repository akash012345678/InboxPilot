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
export async function summarizeEmail({
  subject,
  body,
  receivedAt = new Date(),
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
}) {
  const refDate = receivedAt ? new Date(receivedAt) : new Date();
  const refIso = Number.isNaN(refDate.getTime()) ? new Date().toISOString() : refDate.toISOString();

  const prompt = [
    'You are InboxPilot, an email summarization assistant.',
    'Extract a concise summary, key points, explicit dates/deadlines/events, structured follow-ups, and required actions from the email.',
    'STRICT RULE FOR DATES AND FOLLOW-UPS:',
    '- Extract interviews, meetings, exams, appointments, and deadlines even if no reply is required.',
    `- Reference timestamp for relative dates ("tomorrow", "next Friday"): ${refIso} (timezone: ${timezone}). Resolve relative dates to YYYY-MM-DD.`,
    '- NEVER use the email received/sent header timestamp itself as a deadline, and NEVER invent or guess dates.',
    '- If no explicit date is mentioned in the email content, return empty arrays for datesAndDeadlines and followups.',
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
        description: 'Explicitly mentioned dates, meeting times, or deadlines from the email body/subject.',
      },
      followups: {
        type: 'ARRAY',
        description: 'Structured follow-ups ONLY for explicitly mentioned dates/events in the email content.',
        items: {
          type: 'OBJECT',
          properties: {
            date: {
              type: 'STRING',
              description: 'Resolved YYYY-MM-DD date explicitly stated or resolved from relative phrase.',
            },
            time: {
              type: 'STRING',
              description: 'Explicit time if mentioned (e.g., "10:00 AM"), otherwise empty string.',
            },
            dateType: {
              type: 'STRING',
              enum: ['deadline', 'interview', 'meeting', 'appointment', 'event'],
              description: 'Category of the extracted date.',
            },
            eventType: {
              type: 'STRING',
              enum: ['interview', 'meeting', 'examination', 'appointment', 'deadline', 'event'],
            },
            eventTitle: {
              type: 'STRING',
              description: 'Clear human-readable title of the event or deadline.',
            },
            action: {
              type: 'STRING',
              description: 'Specific follow-up action tied to this date.',
            },
            sourceContext: {
              type: 'STRING',
              description: 'Short verbatim quote or context from the email mentioning this date.',
            },
          },
          required: ['date', 'time', 'dateType', 'eventType', 'eventTitle', 'action', 'sourceContext'],
        },
      },
      requiredActions: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Concrete next steps or actions requested from the recipient.',
      },
    },
    required: ['summary', 'importantPoints', 'datesAndDeadlines', 'followups', 'requiredActions'],
  };

  return generateStructuredJson(prompt, schema);
}

export function sanitizeReplyPlaceholders(draftText = '', senderName = '') {
  const cleanName = String(senderName || '').trim();
  const placeholderRegex =
    /(?:\[|\{\{|<)\s*(?:Insert\s+)?(?:Your(?:\s+Full)?\s+Name|Sender(?:'s)?\s+Name|Account\s+Owner\s+Name|Your\s+Signature|Name)(?:\s+Here)?\s*(?:\]|\}\}|>)/gi;
  let cleaned = String(draftText || '').replace(placeholderRegex, cleanName);
  cleaned = cleaned.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // If a sender display name is available and the draft ends with a bare closing, append it
  if (
    cleanName &&
    /(?:Best regards|Kind regards|Warm regards|Regards|Sincerely|Thanks|Thank you),?\s*$/i.test(
      cleaned
    )
  ) {
    cleaned = `${cleaned}\n${cleanName}`;
  }

  return cleaned;
}

/**
 * Generate a contextual draft reply in the requested tone without sending anything.
 */
export async function generateReply({
  subject,
  body,
  tone = 'Professional',
  senderName = '',
  recipient = '',
}) {
  const cleanSenderName = String(senderName || '').trim();
  const cleanRecipient = String(recipient || '').trim();

  const signatureInstruction = cleanSenderName
    ? `Sign the email using the connected account owner's exact display name: "${cleanSenderName}" (e.g., "Best regards,\\n${cleanSenderName}").`
    : 'The sender display name is unavailable. End with a polite closing (e.g., "Best regards,") and leave the name line blank. NEVER invent or guess a sender name.';

  const prompt = [
    'You are InboxPilot, an email drafting assistant.',
    `Write a contextual email reply draft in a ${tone} tone.`,
    cleanRecipient ? `Replying to (Recipient): ${cleanRecipient}` : '',
    cleanSenderName ? `Sender Name (You): ${cleanSenderName}` : '',
    'STRICT RULES:',
    '- NEVER confuse the recipient name with the sender name.',
    '- NEVER use placeholder brackets such as [Your Name], [Sender Name], or [Your Full Name].',
    `- ${signatureInstruction}`,
    '',
    `Original Subject: ${subject}`,
    `Original Body:\n${body}`,
  ]
    .filter(Boolean)
    .join('\n');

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

  const result = await generateStructuredJson(prompt, schema);
  return {
    ...result,
    draft: sanitizeReplyPlaceholders(result?.draft, cleanSenderName),
  };
}

const UNDERSTANDING_INTENTS = [
  'interview_schedule',
  'Job opportunity',
  'Interview invitation',
  'Registration/application',
  'Meeting invitation',
  'Deadline notification',
  'Payment notification',
  'Document request',
  'Personal communication',
  'Promotional email',
  'Newsletter',
  'General information',
  'Other',
];

const UNDERSTANDING_DECISION_TYPES = [
  'reply_required',
  'deadline_tracking',
  'event_tracking',
  'registration_or_application',
  'document_or_information_request',
  'information_review',
  'no_action_required',
];

/**
 * Perform full AI email understanding and structured decision proposal.
 * Resolves relative dates using the provided reference timestamp, never invents dates,
 * and distinguishes "no reply required" from "no action required".
 */
export async function understandAndDecideEmail({
  subject,
  from = '',
  body,
  receivedAt = new Date(),
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
}) {
  const refDate = receivedAt ? new Date(receivedAt) : new Date();
  const refIso = Number.isNaN(refDate.getTime()) ? new Date().toISOString() : refDate.toISOString();

  const prompt = [
    'You are InboxPilot, an autonomous AI email management agent.',
    'Analyze the email and classify it into one of: (A) Reply-required tasks, (B) Upcoming scheduled events, (C) Deadlines, (D) General information, or (E) No-action emails.',
    '',
    'CRITICAL RULES:',
    '1. "No reply required" or "no confirmation needed" does NOT mean "No action required." If an email schedules an interview, meeting, examination, or appointment, you MUST extract it in detectedDates and use decisionType="event_tracking" (or "reply_required" if a reply is also needed).',
    '2. For scheduled interviews, meetings, or exams, set priority="High" and category="Job" (if job/interview related).',
    `3. Reference timestamp for relative dates ("tomorrow", "next Friday", "in two days"): ${refIso} (timezone: ${timezone}). Resolve relative dates to YYYY-MM-DD using this reference timestamp.`,
    '4. NEVER treat the email receivedAt header timestamp itself as an event date.',
    '5. NEVER invent dates. If a date is vague/ambiguous (e.g. "sometime next month", "soon") or absent, return detectedDates: [] and set confidence < 0.65 if ambiguous.',
    '6. For interview schedules, prefer intent="interview_schedule".',
    '',
    `Allowed intents: ${UNDERSTANDING_INTENTS.join(', ')}.`,
    `Allowed decisionTypes: ${UNDERSTANDING_DECISION_TYPES.join(', ')}.`,
    `Allowed categories: ${ALLOWED_CATEGORIES.join(', ')}.`,
    `Allowed priorities: ${ALLOWED_PRIORITIES.join(', ')}.`,
    '',
    `From: ${from}`,
    `Subject: ${subject}`,
    `Body:\n${body}`,
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      intent: { type: 'STRING', enum: UNDERSTANDING_INTENTS },
      purpose: { type: 'STRING', description: 'Main subject and purpose of the email.' },
      senderRequest: { type: 'STRING', description: 'What the sender is requesting, if anything.' },
      importantInformation: { type: 'ARRAY', items: { type: 'STRING' } },
      detectedDates: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            date: {
              type: 'STRING',
              description: 'Resolved YYYY-MM-DD date explicitly stated or resolved from relative phrase.',
            },
            time: {
              type: 'STRING',
              description: 'Explicit time if mentioned (e.g., "10:00 AM"), otherwise empty string.',
            },
            dateType: {
              type: 'STRING',
              enum: ['deadline', 'interview', 'meeting', 'appointment', 'event'],
            },
            eventType: {
              type: 'STRING',
              enum: ['interview', 'meeting', 'examination', 'appointment', 'deadline', 'event'],
            },
            eventTitle: {
              type: 'STRING',
              description: 'Clear human-readable title of the event or deadline.',
            },
            action: { type: 'STRING' },
            sourceContext: { type: 'STRING' },
          },
          required: ['date', 'time', 'dateType', 'eventType', 'eventTitle', 'action', 'sourceContext'],
        },
      },
      requiredActions: { type: 'ARRAY', items: { type: 'STRING' } },
      requiresReply: { type: 'BOOLEAN' },
      needsAttention: { type: 'BOOLEAN' },
      category: { type: 'STRING', enum: ALLOWED_CATEGORIES },
      priority: { type: 'STRING', enum: ALLOWED_PRIORITIES },
      sentiment: { type: 'STRING' },
      decisionType: { type: 'STRING', enum: UNDERSTANDING_DECISION_TYPES },
      recommendedAction: { type: 'STRING' },
      reason: { type: 'STRING' },
      confidence: { type: 'NUMBER' },
    },
    required: [
      'intent',
      'purpose',
      'senderRequest',
      'importantInformation',
      'detectedDates',
      'requiredActions',
      'requiresReply',
      'needsAttention',
      'category',
      'priority',
      'sentiment',
      'decisionType',
      'recommendedAction',
      'reason',
      'confidence',
    ],
  };

  return generateStructuredJson(prompt, schema);
}
