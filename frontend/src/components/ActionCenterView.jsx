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
  pending_analysis: 'bg-[#F5ECDD] text-[#333333]/80 ring-[#333333]/20',
  reply_required: 'bg-[#C65D2E] text-[#F5ECDD] ring-[#C65D2E]',
  deadline_tracking: 'bg-[#F5ECDD] text-[#333333] ring-[#C65D2E]',
  event_tracking: 'bg-[#F5ECDD] text-[#333333] ring-[#333333]/30',
  registration_or_application: 'bg-[#333333] text-[#F5ECDD] ring-[#333333]',
  document_or_information_request: 'bg-[#C65D2E] text-[#F5ECDD] ring-[#C65D2E]',
  information_review: 'bg-[#F5ECDD] text-[#333333] ring-[#333333]/25',
  no_action_required: 'bg-[#F5ECDD] text-[#333333]/70 ring-[#333333]/15',
};

/**
 * AI Decision & Action Center dashboard.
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
      <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center">
        <Zap className="mx-auto h-8 w-8 text-[#C65D2E]" />
        <h3 className="mt-3 text-base font-semibold text-[#333333]">Action Center</h3>
        <p className="mt-1 text-sm text-[#333333]/70">
          Connect your Gmail account to detect emails requiring action.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#333333]">Action Center</h2>
          <p className="mt-1 text-sm text-[#333333]/75">
            Structured AI decisions, risk evaluation, and permitted internal action execution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={handleReprocessPending}
              disabled={reprocessing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-60"
            >
              {reprocessing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {reprocessing
                ? 'Analyzing Pending...'
                : `Analyze ${pendingCount} Pending Email(s)`}
            </button>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#333333]">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#333333]/40 bg-[#F5ECDD] accent-[#C65D2E]"
            />
            Include &quot;No Action Required&quot;
          </label>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#C65D2E] bg-[#F5ECDD] px-4 py-3 text-sm font-medium text-[#333333]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#C65D2E]" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-4 py-3 text-sm font-medium text-[#333333]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#333333]" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="text-xs font-semibold text-[#333333] underline hover:text-[#C65D2E]"
          >
            Open Approvals
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-12 text-sm text-[#333333]/70">
          <Loader2 className="h-4 w-4 animate-spin text-[#C65D2E]" />
          Analyzing action queue...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center text-sm text-[#333333]/70">
          No emails currently require action.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleItems.map((email) => (
            <div
              key={email._id}
              className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-5 transition-colors hover:border-[#333333]/45"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                        ACTION_BADGE_STYLES[email.actionType] ||
                        ACTION_BADGE_STYLES.no_action_required
                      }`}
                    >
                      {email.actionLabel}
                    </span>
                    {email.intent && (
                      <span className="rounded-md border border-[#333333]/20 bg-[#F5ECDD] px-2 py-0.5 text-[11px] font-medium text-[#333333]">
                        {email.intent}
                      </span>
                    )}
                    <span className="rounded-md border border-[#333333]/15 bg-[#F5ECDD] px-2 py-0.5 text-[11px] text-[#333333]/80">
                      Risk: {email.riskLevel || 'low'}
                    </span>
                    {typeof email.confidence === 'number' && (
                      <span className="rounded-md border border-[#333333]/15 bg-[#F5ECDD] px-2 py-0.5 text-[11px] text-[#333333]/80">
                        {(email.confidence * 100).toFixed(0)}% confidence
                      </span>
                    )}
                    {email.decisionStatus === 'needs_review' && (
                      <span className="rounded-md bg-[#C65D2E] px-2 py-0.5 text-[11px] font-semibold text-[#F5ECDD]">
                        Needs Review
                      </span>
                    )}
                    {email.requiresReply === true &&
                      email.hasPendingDraft &&
                      !email.hasSentReply &&
                      email.replyStatus !== 'sent' && (
                        <span className="rounded-md border border-[#C65D2E]/45 bg-[#F5ECDD] px-2 py-0.5 text-[11px] font-semibold text-[#333333]">
                          Draft Awaiting Approval
                        </span>
                      )}
                    {email.latestAction?.executionStatus && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#333333]/20 bg-[#F5ECDD] px-2 py-0.5 text-[11px] font-medium text-[#333333]">
                        <Clock className="h-3 w-3 text-[#C65D2E]" />
                        {email.latestAction.executionStatus}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2.5 text-base font-semibold text-[#333333]">{email.subject}</h3>
                  <p className="mt-0.5 text-xs text-[#333333]/75">
                    From {email.from} · {new Date(email.receivedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {email.decisionStatus === 'needs_review' ? (
                    <button
                      type="button"
                      onClick={() => onOpenEmail(email._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90"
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-60"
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
                  {email.hasSentReply || email.replyStatus === 'sent' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3.5 py-2 text-xs font-semibold text-[#333333]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#C65D2E]" />
                      Reply Sent
                    </span>
                  ) : (
                    email.requiresReply === true &&
                    (email.hasPendingDraft ? (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate('approvals', {
                            emailId: email._id,
                            draftId: email.pendingDraftId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#333333] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#333333]/90"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#C65D2E]" />
                        Review Draft in Approvals
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePrepareDraft(email._id)}
                        disabled={draftingId === email._id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#333333] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#333333]/90 disabled:opacity-60"
                      >
                        {draftingId === email._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F5ECDD]" />
                        ) : (
                          <Reply className="h-3.5 w-3.5 text-[#C65D2E]" />
                        )}
                        {draftingId === email._id ? 'Generating Draft...' : 'Prepare Reply Draft'}
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3.5 py-2 text-xs font-medium text-[#333333] hover:bg-[#F5ECDD]"
                  >
                    Inspect
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 border-t border-[#333333]/12 pt-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#333333]/70">
                    What Agent Understood
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#333333]">
                    {email.summary || email.classificationReason || 'Classified from email content.'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#333333]/70">
                    Recommended Action
                  </p>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-[#333333]">
                    {email.recommendedAction}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#333333]/70">
                    Why Necessary
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#333333]/85">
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
