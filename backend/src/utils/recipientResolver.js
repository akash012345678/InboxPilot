const EMAIL_REGEX = /^[^\s@<>,"']+@[^\s@<>,"']+\.[^\s@<>,"']{2,}$/;

const NO_REPLY_LOCAL_REGEX =
  /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|notifications?|bounces?)$/i;

const NO_REPLY_FULL_REGEX = /no[-_.]?reply@accounts\.google\.com/i;

/**
 * Parse a single RFC 5322 address like `"Display Name" <user@domain.com>` or `user@domain.com`.
 * Returns null if missing, invalid, or ambiguous (multiple addresses).
 */
export function parseEmailAddress(raw = '') {
  const input = String(raw || '').trim();
  if (!input) return null;

  // Reject multiple comma-separated addresses outside quotes as ambiguous
  const withoutQuotes = input.replace(/"[^"]*"/g, '');
  if (withoutQuotes.includes(',')) {
    return null;
  }

  const angleMatch = input.match(/^(.*?)\s*<\s*([^<>]+)\s*>$/);
  let displayName = '';
  let address = '';

  if (angleMatch) {
    displayName = angleMatch[1].replace(/^["']|["']$/g, '').trim();
    address = angleMatch[2].trim().toLowerCase();
  } else {
    address = input.replace(/^["']|["']$/g, '').trim().toLowerCase();
  }

  if (!EMAIL_REGEX.test(address)) {
    return null;
  }

  const toHeader = displayName
    ? `"${displayName.replace(/"/g, '')}" <${address}>`
    : address;

  return { raw: input, displayName, address, toHeader };
}

/**
 * Return true if the email address is an automated no-reply or notification address.
 */
export function isNoReplyAddress(address = '') {
  const clean = String(address || '').trim().toLowerCase();
  if (!clean) return false;
  if (NO_REPLY_FULL_REGEX.test(clean)) return true;
  const localPart = clean.split('@')[0] || '';
  return NO_REPLY_LOCAL_REGEX.test(localPart);
}

/**
 * Strictly resolve and validate the reply recipient from the stored original Email.
 * - Prefers valid Reply-To, falls back to From.
 * - Never extracts recipients from email body text.
 * - Rejects missing/invalid/ambiguous addresses, no-reply addresses, and accidental self-replies.
 */
export function resolveReplyRecipient(
  email,
  connectedAccountEmail = '',
  { allowSelfReply = false } = {}
) {
  if (!email) {
    const err = new Error('Original email record is missing.');
    err.statusCode = 404;
    throw err;
  }

  const replyToParsed = email.replyTo ? parseEmailAddress(email.replyTo) : null;
  const fromParsed = email.from ? parseEmailAddress(email.from) : null;

  let chosen = null;
  let source = null;

  if (replyToParsed && !isNoReplyAddress(replyToParsed.address)) {
    chosen = replyToParsed;
    source = 'reply-to';
  } else if (fromParsed) {
    chosen = fromParsed;
    source = 'from';
  } else if (replyToParsed) {
    chosen = replyToParsed;
    source = 'reply-to';
  }

  if (!chosen) {
    const err = new Error(
      'Unable to resolve a valid recipient address from the original email headers.'
    );
    err.statusCode = 400;
    throw err;
  }

  if (isNoReplyAddress(chosen.address)) {
    const err = new Error(
      `Cannot send reply to automated no-reply address (${chosen.address}).`
    );
    err.statusCode = 400;
    throw err;
  }

  const normalizedConnected = String(connectedAccountEmail || '').trim().toLowerCase();
  const isSelfReply = Boolean(normalizedConnected && chosen.address === normalizedConnected);

  if (isSelfReply && !allowSelfReply) {
    const err = new Error(
      `Self-reply blocked: resolved recipient (${chosen.address}) matches your connected Gmail account.`
    );
    err.statusCode = 400;
    throw err;
  }

  return {
    ...chosen,
    source,
    isSelfReply,
  };
}
