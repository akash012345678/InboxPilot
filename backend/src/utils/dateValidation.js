const VALID_DATE_TYPES = new Set([
  'deadline',
  'interview',
  'meeting',
  'appointment',
  'event',
]);

/**
 * Validate that a date string is an explicit, parseable non-past date
 * and never an email received timestamp label.
 */
export function isValidUpcomingDate(dateStr = '') {
  const raw = String(dateStr || '').trim();
  if (!raw) return false;
  if (/email received date/i.test(raw)) return false;

  const parsedMs = Date.parse(raw);
  if (Number.isNaN(parsedMs)) return false;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return parsedMs >= startOfToday.getTime();
}

/**
 * Normalize and deduplicate extracted follow-up dates by emailId + date + action.
 */
export function normalizeAndDeduplicateFollowups(
  emailId,
  rawFollowups = [],
  { onlyUpcoming = false } = {}
) {
  const seen = new Set();
  const result = [];

  for (const item of rawFollowups) {
    const date = typeof item?.date === 'string' ? item.date.trim() : '';
    const action = typeof item?.action === 'string' ? item.action.trim() : '';
    if (!date || !action) continue;
    if (/email received date/i.test(date)) continue;
    if (onlyUpcoming && !isValidUpcomingDate(date)) continue;

    const dateType = VALID_DATE_TYPES.has(item?.dateType) ? item.dateType : 'event';
    const sourceContext =
      typeof item?.sourceContext === 'string' ? item.sourceContext.trim() : '';

    const dedupKey = `${String(emailId)}::${date.toLowerCase()}::${action.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    result.push({ date, dateType, action, sourceContext });
  }

  return result;
}
