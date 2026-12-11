const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Send a JSON request to the backend API and normalize error messages.
 */
async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const details = Array.isArray(data?.details) ? ` ${data.details.join(' ')}` : '';
    const message = data?.message
      ? `${data.message}${details}`
      : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data;
}

export function getGoogleAuthStartUrl() {
  return `${API_BASE_URL}/auth/google`;
}

export async function fetchHealth() {
  const data = await requestJson('/health');
  return {
    ...data,
    status: data?.status || 'ok',
    dbConnected: Boolean(data?.dbConnected),
    aiConfigured: Boolean(data?.aiConfigured),
    aiModel: data?.aiModel || 'gemini-2.5-flash',
    gmailConnected: Boolean(data?.gmailConnected),
    gmailEmail: data?.gmailEmail || null,
    totalSyncedEmails: Number(data?.totalSyncedEmails || 0),
    lastSyncedAt: data?.lastSyncedAt || null,
  };
}

export function fetchAuthStatus() {
  return requestJson('/auth/status');
}

export function disconnectGmailApi() {
  return requestJson('/auth/disconnect', { method: 'POST' });
}

export function syncGmailApi({ maxResults = 15, pageToken = '', unreadOnly = false } = {}) {
  return requestJson('/gmail/sync', {
    method: 'POST',
    body: JSON.stringify({ maxResults, pageToken, unreadOnly }),
  });
}

export function fetchGmailMessages({
  page = 1,
  limit = 15,
  category = 'All',
  priority = 'All',
  unreadOnly = false,
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    unreadOnly: String(Boolean(unreadOnly)),
  });
  if (category && category !== 'All') params.set('category', category);
  if (priority && priority !== 'All') params.set('priority', priority);
  return requestJson(`/gmail/messages?${params.toString()}`);
}

export function fetchGmailMessageDetail(id) {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}`);
}

export function classifyGmailMessageApi(id) {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}/classify`, {
    method: 'POST',
  });
}

export function summarizeGmailMessageApi(id) {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}/summarize`, {
    method: 'POST',
  });
}

export function draftGmailReplyApi(id, tone = 'Professional') {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}/draft-reply`, {
    method: 'POST',
    body: JSON.stringify({ tone }),
  });
}

export function fetchAgentOverview() {
  return requestJson('/gmail/overview');
}

export function fetchReplyDrafts() {
  return requestJson('/gmail/drafts');
}

export function updateReplyDraftApi(draftId, payload) {
  return requestJson(`/gmail/drafts/${encodeURIComponent(draftId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function sendReplyDraftApi(draftId, { approveIfPending = false, confirmSend = true } = {}) {
  return requestJson(`/gmail/drafts/${encodeURIComponent(draftId)}/send`, {
    method: 'POST',
    body: JSON.stringify({ approveIfPending, confirmSend }),
  });
}

export function fetchFollowups() {
  return requestJson('/gmail/followups');
}

export function fetchActionCenter() {
  return requestJson('/gmail/action-center');
}

export function reprocessPendingEmailsApi(limit = 25) {
  return requestJson('/gmail/reprocess-pending', {
    method: 'POST',
    body: JSON.stringify({ limit }),
  });
}

export function decideGmailMessageApi(id) {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
  });
}

export function executeGmailMessageApi(id, actionType = null) {
  return requestJson(`/gmail/messages/${encodeURIComponent(id)}/execute`, {
    method: 'POST',
    body: JSON.stringify(actionType ? { actionType } : {}),
  });
}

export function fetchDecisions() {
  return requestJson('/gmail/decisions');
}

export function fetchAgentActions() {
  return requestJson('/gmail/actions');
}

export function approveAgentActionApi(actionId) {
  return requestJson(`/gmail/actions/${encodeURIComponent(actionId)}/approve`, {
    method: 'PATCH',
  });
}

export function rejectAgentActionApi(actionId) {
  return requestJson(`/gmail/actions/${encodeURIComponent(actionId)}/reject`, {
    method: 'PATCH',
  });
}

export function fetchAgentMemory() {
  return requestJson('/gmail/agent-memory');
}

export function fetchAgentActivity(limit = 40) {
  return requestJson(`/gmail/activity?limit=${encodeURIComponent(limit)}`);
}

export function classifyEmailApi({ subject, body }) {
  return requestJson('/ai/classify', {
    method: 'POST',
    body: JSON.stringify({ subject, body }),
  });
}

export function summarizeEmailApi({ subject, body }) {
  return requestJson('/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({ subject, body }),
  });
}

export function generateReplyApi({ subject, body, tone }) {
  return requestJson('/ai/generate-reply', {
    method: 'POST',
    body: JSON.stringify({ subject, body, tone }),
  });
}
