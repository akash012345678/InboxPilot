import { useEffect, useState } from 'react';
import {
  Zap,
  Loader2,
  AlertCircle,
  ArrowRight,
  Reply,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  fetchActionCenter,
  draftGmailReplyApi,
  reprocessPendingEmailsApi,
  executeGmailMessageApi,
} from '../api/aiClient';

const ACTION_BADGE_STYLES = {
  pending_analysis: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  reply_required: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  deadline_tracking: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  event_tracking: 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30',
  registration_or_application: 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30',
  document_or_information_request: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  information_review: 'bg-amber-500/15 text-amber-200 ring-amber-500/30',
  no_action_required: 'bg-slate-800 text-slate-300 ring-slate-700',
};

/**
 * Dedicated Action Center distinguishing reply required, deadline tracking,
 * event tracking, information review, and no action required.
 */
export default function ActionCenterView({
  isConnected,
  onOpenEmail,
  onNavigate,
  onRefreshStatus,
}) {
  const [items, setItems] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [executingId, setExecutingId] = useState(null);
  const [error, setError] = useState('');
  const [draftingId, setDraftingId] = useState(null);
  const [notice, setNotice] = useState('');

  async function loadActionable() {
    if (!isConnected) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchActionCenter();
      setItems(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load action items');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadActionable();
  }, [isConnected]);

  async function handleReprocessPending() {
    setReprocessing(true);
    setError('');
    setNotice('');
    try {
      const res = await reprocessPendingEmailsApi(25);
      setNotice(
        `Processed ${res.processedCount} of ${res.totalPending} pending email(s).`
      );
      await loadActionable();
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reprocess pending emails');
    } finally {
      setReprocessing(false);
    }
  }

  async function handlePrepareDraft(emailId) {
    if (draftingId) return;
    setDraftingId(emailId);
    setError('');
    setNotice('');
    try {
      const res = await draftGmailReplyApi(emailId, 'Professional');
      setItems((prev) =>
        prev.map((item) =>
          item._id === emailId
            ? {
                ...item,
                hasPendingDraft: true,
                pendingDraftId: res?.draft?._id || item.pendingDraftId,
              }
            : item
        )
      );
      await onRefreshStatus?.();
      setNotice(
        res?.reusedExisting
          ? `A pending reply draft ("${res?.draft?.subject}") is already waiting in Approvals.`
          : `Reply draft "${res?.draft?.subject || ''}" generated and saved to Approvals (not sent).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate reply draft');
    } finally {
      setDraftingId(null);
    }
  }

  async function handleExecuteAction(emailId) {
    setExecutingId(emailId);
    setError('');
    setNotice('');
    try {
      const { action } = await executeGmailMessageApi(emailId);
      setNotice(
        `Decision & action "${action.actionType}" status: ${action.executionStatus}.`
      );
      await loadActionable();
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute action');
    } finally {
      setExecutingId(null);
    }
  }

  const pendingCount = items.filter((item) => item.actionType === 'pending_analysis').length;
  const visibleItems = showAll
    ? items
    : items.filter((item) => item.actionType !== 'no_action_required');

  if (!isConnected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center">
        <Zap className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-3 text-base font-semibold text-white">Action Center</h3>
        <p className="mt-1 text-sm text-slate-400">
          Connect your Gmail account to detect emails requiring action.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Action Center</h2>
          <p className="mt-1 text-sm text-slate-400">
            Action recommendations derived from email content, Gemini classification, and extracted summaries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={handleReprocessPending}
              disabled={reprocessing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3.5 py-2 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/30 disabled:opacity-60"
            >
              {reprocessing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {reprocessing
                ? 'Analyzing Pending...'
                : `Analyze ${pendingCount} Pending Email(s)`}
            </button>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500"
            />
            Include &quot;No Action Required&quot;
          </label>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="text-xs font-medium underline"
          >
            Open Approvals
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800/80 bg-[#0b1120] p-12 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Analyzing action queue...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center text-sm text-slate-400">
          No emails currently require action.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleItems.map((email) => (
            <div
              key={email._id}
              className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5 transition-colors hover:border-slate-700/80"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                        ACTION_BADGE_STYLES[email.actionType] ||
                        ACTION_BADGE_STYLES.no_action_required
                      }`}
                    >
                      {email.actionLabel}
                    </span>
                    {email.intent && (
                      <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-200">
                        {email.intent}
                      </span>
                    )}
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      Risk: {email.riskLevel || 'low'}
                    </span>
                    {typeof email.confidence === 'number' && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        {(email.confidence * 100).toFixed(0)}% confidence
                      </span>
                    )}
                    {email.decisionStatus === 'needs_review' && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-200">
                        Needs Review
                      </span>
                    )}
                    {email.hasPendingDraft && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                        Draft Awaiting Approval
                      </span>
                    )}
                    {email.latestAction?.executionStatus && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                        <Clock className="h-3 w-3" />
                        {email.latestAction.executionStatus}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-white">{email.subject}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    From {email.from} · {new Date(email.receivedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {email.decisionStatus === 'needs_review' ? (
                    <button
                      type="button"
                      onClick={() => onOpenEmail(email._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3.5 py-2 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/30"
                    >
                      Review Decision
                    </button>
                  ) : (
                    !email.requiresApproval &&
                    email.actionType !== 'no_action_required' && (
                      <button
                        type="button"
                        onClick={() => handleExecuteAction(email._id)}
                        disabled={executingId === email._id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                      >
                        {executingId === email._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Zap className="h-3.5 w-3.5" />
                        )}
                        Execute Action
                      </button>
                    )
                  )}
                  {email.requiresReply &&
                    (email.hasPendingDraft ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('approvals')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Review Draft in Approvals
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePrepareDraft(email._id)}
                        disabled={draftingId === email._id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-60"
                      >
                        {draftingId === email._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Reply className="h-3.5 w-3.5" />
                        )}
                        {draftingId === email._id ? 'Generating Draft...' : 'Prepare Reply Draft'}
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Inspect
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    What Agent Understood
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {email.summary || email.classificationReason || 'Classified from email content.'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Recommended Action
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-indigo-300">
                    {email.recommendedAction}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Why Necessary
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {email.classificationReason ||
                      `Priority: ${email.priority} · Sentiment: ${email.sentiment || 'Neutral'}`}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
