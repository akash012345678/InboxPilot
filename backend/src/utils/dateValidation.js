const VALID_DATE_TYPES = new Set([
  'deadline',
  'interview',
  'meeting',
  'appointment',
  'event',
]);

const VALID_EVENT_TYPES = new Set([
  'interview',
  'meeting',
  'examination',
  'appointment',
  'deadline',
  'event',
]);

const WEEKDAYS = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function toIsoDateOnly(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Resolve explicit or relative date expressions (e.g., "tomorrow", "next Friday", "in 2 days")
 * against a reference timestamp. Rejects vague expressions and received-date labels.
 */
export function resolveDateExpression(dateStr = '', referenceDate = new Date()) {
  const raw = String(dateStr || '').trim();
  if (!raw) return null;
  if (/email received date/i.test(raw)) return null;

  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const base = Number.isNaN(ref.getTime()) ? new Date() : ref;
  const lower = raw.toLowerCase();

  if (lower === 'today') {
    return toIsoDateOnly(base);
  }

  if (lower === 'tomorrow') {
    const d = new Date(base);
    d.setDate(d.getDate() + 1);
    return toIsoDateOnly(d);
  }

  const inDaysMatch = lower.match(/^in\s+(\d+)\s+days?$/);
  if (inDaysMatch) {
    const d = new Date(base);
    d.setDate(d.getDate() + Number(inDaysMatch[1]));
    return toIsoDateOnly(d);
  }

  const nextWeekdayMatch = lower.match(
    /^next\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/
  );
  if (nextWeekdayMatch) {
    const targetDay = WEEKDAYS[nextWeekdayMatch[1]];
    const d = new Date(base);
    const currentDay = d.getDay();
    let diff = (targetDay - currentDay + 7) % 7;
    if (diff === 0) diff = 7;
    d.setDate(d.getDate() + diff);
    return toIsoDateOnly(d);
  }

  const parsedMs = Date.parse(raw);
  if (Number.isNaN(parsedMs)) return null;

  return toIsoDateOnly(new Date(parsedMs));
}

/**
 * Validate that a date string is an explicit, parseable non-past date
 * and never an email received timestamp label.
 */
export function isValidUpcomingDate(dateStr = '', referenceDate = new Date()) {
  const resolved = resolveDateExpression(dateStr, referenceDate);
  if (!resolved) return false;

  const parsedMs = Date.parse(`${resolved}T00:00:00`);
  if (Number.isNaN(parsedMs)) return false;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return parsedMs >= startOfToday.getTime();
}

/**
 * Normalize and deduplicate extracted follow-up dates/events by emailId + date + action.
 */
export function normalizeAndDeduplicateFollowups(
  emailId,
  rawFollowups = [],
  { onlyUpcoming = false, referenceDate = new Date() } = {}
) {
  const seen = new Set();
  const result = [];

  for (const item of rawFollowups) {
    const rawDate = typeof item?.date === 'string' ? item.date.trim() : '';
    const action = typeof item?.action === 'string' ? item.action.trim() : '';
    if (!rawDate || !action) continue;
    if (/email received date/i.test(rawDate)) continue;

    const resolvedDate = resolveDateExpression(rawDate, referenceDate);
    if (!resolvedDate) continue;
    if (onlyUpcoming && !isValidUpcomingDate(resolvedDate, referenceDate)) continue;

    const dateType = VALID_DATE_TYPES.has(item?.dateType) ? item.dateType : 'event';
    const eventType = VALID_EVENT_TYPES.has(item?.eventType) ? item.eventType : dateType;
    const time = typeof item?.time === 'string' ? item.time.trim() : '';
    const eventTitle =
      typeof item?.eventTitle === 'string' && item.eventTitle.trim()
        ? item.eventTitle.trim()
        : action;
    const sourceContext =
      typeof item?.sourceContext === 'string' ? item.sourceContext.trim() : '';

    const dedupKey = `${String(emailId)}::${resolvedDate.toLowerCase()}::${action.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    result.push({
      date: resolvedDate,
      time,
      dateType,
      eventType,
      eventTitle,
      action,
      sourceContext,
    });
  }

  return result;
}
