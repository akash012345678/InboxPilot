import { useEffect, useState } from 'react';
import {
  Mail,
  RefreshCw,
  LogOut,
  Loader2,
  AlertCircle,
  Sparkles,
  Reply,
  ChevronLeft,
  ChevronRight,
  Inbox,
  CheckCircle2,
} from 'lucide-react';
import {
  getGoogleAuthStartUrl,
  disconnectGmailApi,
  syncGmailApi,
  fetchGmailMessages,
  fetchGmailMessageDetail,
  classifyGmailMessageApi,
  summarizeGmailMessageApi,
  draftGmailReplyApi,
} from '../api/aiClient';

const CATEGORIES = ['All', 'Job', 'Personal', 'Promotion', 'Important', 'Other'];
const PRIORITIES = ['All', 'High', 'Medium', 'Low'];
const TONES = ['Professional', 'Friendly', 'Formal', 'Concise'];

const PRIORITY_STYLES = {
  High: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  Medium: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  Low: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
};

function formatDateTime(value) {
  if (!value) return 'Never';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString();
}

/**
 * Smart Inbox view connected to real Gmail OAuth, MongoDB persistence, and Gemini AI workflows.
 */
export default function SmartInboxView({
  authStatus,
  oauthNotice,
  onClearOauthNotice,
  onRefreshStatus,
  initialSelectedEmailId = null,
}) {
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [category, setCategory] = useState('All');
  const [priority, setPriority] = useState('All');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [listLoading, setListLoading] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [disconnectLoading, setDisconnectLoading] = useState(false);
  const [error, setError] = useState('');
  const [syncMessage, setSyncMessage] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [classifyLoading, setClassifyLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [draftLoading, setDraftLoading] = useState(false);
  const [replyTone, setReplyTone] = useState('Professional');

  const isConnected = Boolean(authStatus?.connected);
  const account = authStatus?.account;

  async function loadMessages(targetPage = pagination.page) {
    if (!isConnected) {
      setMessages([]);
      setSelectedDetail(null);
      return;
    }

    setListLoading(true);
    setError('');
    try {
      const data = await fetchGmailMessages({
        page: targetPage,
        limit: 15,
        category,
        priority,
        unreadOnly,
      });
      setMessages(data.messages || []);
      setPagination(data.pagination || { page: targetPage, limit: 15, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load synchronized emails');
    } finally {
      setListLoading(false);
    }
  }

  useEffect(() => {
    if (isConnected) {
      loadMessages(1);
    } else {
      setMessages([]);
      setSelectedId(null);
      setSelectedDetail(null);
    }
  }, [isConnected, category, priority, unreadOnly]);

  useEffect(() => {
    if (isConnected && initialSelectedEmailId) {
      handleSelectEmail(initialSelectedEmailId);
    }
  }, [isConnected, initialSelectedEmailId]);

  async function handleSelectEmail(id) {
    setSelectedId(id);
    setDetailLoading(true);
    setError('');
    try {
      const detail = await fetchGmailMessageDetail(id);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load email details');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSync() {
    setSyncLoading(true);
    setError('');
    setSyncMessage('');
    try {
      const result = await syncGmailApi({ maxResults: 15, unreadOnly });
      setSyncMessage(
        `Synced ${result.syncedCount} email(s) (${result.newCount} newly classified).`
      );
      await onRefreshStatus?.();
      await loadMessages(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gmail synchronization failed');
    } finally {
      setSyncLoading(false);
    }
  }

  async function handleDisconnect() {
    setDisconnectLoading(true);
    setError('');
    setSyncMessage('');
    try {
      await disconnectGmailApi();
      setMessages([]);
      setSelectedId(null);
      setSelectedDetail(null);
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Gmail account');
    } finally {
      setDisconnectLoading(false);
    }
  }

  async function handleClassify() {
    if (!selectedDetail?.email?._id) return;
    setClassifyLoading(true);
    setError('');
    try {
      const { email } = await classifyGmailMessageApi(selectedDetail.email._id);
      setSelectedDetail((prev) => (prev ? { ...prev, email } : prev));
      setMessages((prev) => prev.map((m) => (m._id === email._id ? { ...m, ...email } : m)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to classify email');
    } finally {
      setClassifyLoading(false);
    }
  }

  async function handleSummarize() {
    if (!selectedDetail?.email?._id) return;
    setSummaryLoading(true);
    setError('');
    try {
      const { summary } = await summarizeGmailMessageApi(selectedDetail.email._id);
      setSelectedDetail((prev) => (prev ? { ...prev, summary } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate email summary');
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleGenerateDraft() {
    if (!selectedDetail?.email?._id) return;
    setDraftLoading(true);
    setError('');
    try {
      const { draft } = await draftGmailReplyApi(selectedDetail.email._id, replyTone);
      setSelectedDetail((prev) =>
        prev ? { ...prev, drafts: [draft, ...(prev.drafts || [])] } : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate reply draft');
    } finally {
      setDraftLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {oauthNotice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            oauthNotice.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {oauthNotice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{oauthNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={onClearOauthNotice}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${
              isConnected
                ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                : 'bg-slate-800 text-slate-300 ring-slate-700'
            }`}
          >
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                {isConnected ? account?.emailAddress : 'Gmail Not Connected'}
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                  isConnected
                    ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                    : 'bg-slate-800 text-slate-300 ring-slate-700'
                }`}
              >
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {isConnected
                ? `Last synced: ${formatDateTime(account?.lastSyncedAt)}`
                : 'Connect your testing Gmail account (read-only) to sync real emails.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isConnected ? (
            <a
              href={getGoogleAuthStartUrl()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
            >
              <Mail className="h-4 w-4" />
              Connect Gmail
            </a>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={syncLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                {syncLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {syncLoading ? 'Syncing...' : 'Sync Emails'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={disconnectLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {disconnectLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                Disconnect Gmail
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {syncMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{syncMessage}</span>
        </div>
      )}

      {isConnected && (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
            <div className="flex items-center gap-2">
              <label htmlFor="category-filter" className="text-xs text-slate-400">
                Category
              </label>
              <select
                id="category-filter"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="priority-filter" className="text-xs text-slate-400">
                Priority
              </label>
              <select
                id="priority-filter"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500"
              />
              Unread only
            </label>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70">
                {listLoading ? (
                  <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading emails...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="p-10 text-center">
                    <Inbox className="mx-auto h-8 w-8 text-slate-500" />
                    <p className="mt-3 text-sm font-medium text-slate-300">
                      No synchronized emails found
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Click &quot;Sync Emails&quot; to fetch messages from your connected Gmail
                      inbox.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-800/80">
                    {messages.map((msg) => {
                      const active = selectedId === msg._id;
                      return (
                        <li key={msg._id}>
                          <button
                            type="button"
                            onClick={() => handleSelectEmail(msg._id)}
                            className={`w-full p-4 text-left transition-colors hover:bg-slate-800/50 ${
                              active ? 'bg-indigo-500/10' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                {!msg.isRead && (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full bg-indigo-400"
                                    title="Unread"
                                  />
                                )}
                                <span
                                  className={`truncate text-sm ${
                                    msg.isRead
                                      ? 'font-normal text-slate-200'
                                      : 'font-semibold text-white'
                                  }`}
                                >
                                  {msg.subject}
                                </span>
                              </div>
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                  PRIORITY_STYLES[msg.priority] || PRIORITY_STYLES.Medium
                                }`}
                              >
                                {msg.priority}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-xs text-slate-400">{msg.from}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                {msg.category}
                              </span>
                              {msg.requiresReply && (
                                <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300">
                                  Reply Needed
                                </span>
                              )}
                              <span className="ml-auto">{formatDateTime(msg.receivedAt)}</span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs text-slate-300">
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={pagination.page <= 1 || listLoading}
                    onClick={() => loadMessages(pagination.page - 1)}
                    className="rounded-lg border border-slate-700 p-1.5 hover:bg-slate-800 disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages || listLoading}
                    onClick={() => loadMessages(pagination.page + 1)}
                    className="rounded-lg border border-slate-700 p-1.5 hover:bg-slate-800 disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 lg:col-span-7">
              {detailLoading ? (
                <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading email details...
                </div>
              ) : !selectedDetail?.email ? (
                <div className="p-12 text-center text-sm text-slate-400">
                  Select an email from the list to inspect its content, AI summary, and draft
                  replies.
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="border-b border-slate-800 pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                        {selectedDetail.email.category}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs ${
                          PRIORITY_STYLES[selectedDetail.email.priority] || PRIORITY_STYLES.Medium
                        }`}
                      >
                        {selectedDetail.email.priority} Priority
                      </span>
                      {!selectedDetail.email.isRead && (
                        <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-300">
                          Unread
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-semibold text-white">
                      {selectedDetail.email.subject}
                    </h3>
                    <p className="mt-1 text-xs text-slate-300">
                      From: <span className="text-slate-200">{selectedDetail.email.from}</span>
                    </p>
                    {selectedDetail.email.to?.length > 0 && (
                      <p className="mt-0.5 text-xs text-slate-400">
                        To: {selectedDetail.email.to.join(', ')}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-400">
                      Received: {formatDateTime(selectedDetail.email.receivedAt)}
                    </p>
                    {selectedDetail.email.classificationReason && (
                      <p className="mt-2 text-xs text-indigo-300">
                        AI Note: {selectedDetail.email.classificationReason}
                      </p>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm leading-relaxed text-slate-200">
                    {selectedDetail.email.body}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
                    <button
                      type="button"
                      onClick={handleClassify}
                      disabled={classifyLoading}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
                    >
                      {classifyLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {classifyLoading ? 'Classifying...' : 'Classify / Retry AI'}
                    </button>

                    <button
                      type="button"
                      onClick={handleSummarize}
                      disabled={summaryLoading}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                    >
                      {summaryLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {summaryLoading ? 'Summarizing...' : 'Summarize & Save'}
                    </button>

                    <div className="flex items-center gap-2">
                      <select
                        value={replyTone}
                        onChange={(e) => setReplyTone(e.target.value)}
                        className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200"
                      >
                        {TONES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleGenerateDraft}
                        disabled={draftLoading}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-60"
                      >
                        {draftLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Reply className="h-3.5 w-3.5" />
                        )}
                        {draftLoading ? 'Drafting...' : 'Generate Reply Draft'}
                      </button>
                    </div>
                  </div>

                  {selectedDetail.summary && (
                    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                        Agent Analysis &amp; Extracted Information
                      </h4>
                      <p className="text-sm text-slate-200">
                        {selectedDetail.summary.summary}
                      </p>
                      {selectedDetail.summary.importantPoints?.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Important Information
                          </p>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-300">
                            {selectedDetail.summary.importantPoints.map((pt, idx) => (
                              <li key={idx}>{pt}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {selectedDetail.summary.datesAndDeadlines?.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Detected Dates &amp; Deadlines
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {selectedDetail.summary.datesAndDeadlines.map((dt, idx) => (
                              <span
                                key={idx}
                                className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-200"
                              >
                                {dt}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedDetail.summary.requiredActions?.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Required Actions
                          </p>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-amber-300">
                            {selectedDetail.summary.requiredActions.map((act, idx) => (
                              <li key={idx}>{act}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedDetail.drafts?.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        Saved Reply Drafts (Not Sent)
                      </h4>
                      {selectedDetail.drafts.map((d) => (
                        <div
                          key={d._id}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span className="font-medium text-slate-200">{d.subject}</span>
                            <span>{d.tone}</span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{d.draft}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
