import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Check,
  X,
  Edit3,
  Send,
  Loader2,
  AlertCircle,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import {
  fetchReplyDrafts,
  updateReplyDraftApi,
  sendReplyDraftApi,
  fetchAgentActions,
  approveAgentActionApi,
  rejectAgentActionApi,
} from '../api/aiClient';

/**
 * Human-in-the-loop Approvals interface for reviewing, editing, approving, rejecting,
 * and explicitly sending AI reply drafts via Gmail.
 */
export default function ApprovalsView({
  isConnected,
  authStatus,
  onRefreshStatus,
  approvalTarget = null,
  onClearApprovalTarget,
}) {
  const [drafts, setDrafts] = useState([]);
  const [actions, setActions] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [focusedDraftId, setFocusedDraftId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const hasSendScope = authStatus?.account?.hasSendScope !== false;

  async function loadDrafts() {
    if (!isConnected) {
      setDrafts([]);
      setActions([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [draftRes, actionRes] = await Promise.all([
        fetchReplyDrafts(),
        fetchAgentActions(),
      ]);
      setDrafts(draftRes.drafts || []);
      setActions(actionRes.actions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDrafts();
  }, [isConnected]);

  useEffect(() => {
    if (!approvalTarget || drafts.length === 0) return;
    const match =
      drafts.find((d) => approvalTarget.draftId && String(d._id) === String(approvalTarget.draftId)) ||
      drafts.find(
        (d) =>
          approvalTarget.emailId &&
          String(d.emailId?._id || d.emailId) === String(approvalTarget.emailId) &&
          d.status !== 'discarded'
      ) ||
      drafts.find(
        (d) =>
          approvalTarget.emailId &&
          String(d.emailId?._id || d.emailId) === String(approvalTarget.emailId)
      );

    if (match) {
      if (match.status === 'pending_approval' || match.status === 'draft') {
        setFilter('pending');
      } else {
        setFilter(match.status);
      }
      setFocusedDraftId(match._id);
    }
    onClearApprovalTarget?.();
  }, [approvalTarget, drafts]);

  function startEdit(item) {
    setEditingId(item._id);
    setEditSubject(item.subject);
    setEditBody(item.draft);
  }

  async function handleSaveEdit(draftId) {
    setSavingId(draftId);
    setError('');
    setSuccessNotice('');
    try {
      const { draft } = await updateReplyDraftApi(draftId, {
        subject: editSubject,
        draft: editBody,
      });
      setDrafts((prev) => prev.map((d) => (d._id === draftId ? draft : d)));
      setEditingId(null);
      setSuccessNotice('Draft changes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update draft');
    } finally {
      setSavingId(null);
    }
  }

  async function handleStatusChange(draftId, status) {
    setSavingId(draftId);
    setError('');
    setSuccessNotice('');
    try {
      const { draft } = await updateReplyDraftApi(draftId, { status });
      setDrafts((prev) => prev.map((d) => (d._id === draftId ? draft : d)));
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update approval status');
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmSend() {
    if (!confirmTarget || sendingId) return;
    const { item, approveIfPending } = confirmTarget;
    setSendingId(item._id);
    setError('');
    setSuccessNotice('');
    try {
      const res = await sendReplyDraftApi(item._id, {
        approveIfPending,
        confirmSend: true,
      });
      setDrafts((prev) => prev.map((d) => (d._id === item._id ? res.draft : d)));
      setConfirmTarget(null);
      setSuccessNotice(
        `Sent Successfully to ${res.draft?.sentTo || item.resolvedRecipient?.toHeader || item.emailId?.from || 'recipient'} (Gmail ID: ${res.draft?.sentMessageId || 'confirmed'}).`
      );
      await Promise.all([loadDrafts(), onRefreshStatus?.()]);
    } catch (err) {
      setConfirmTarget(null);
      setError(err instanceof Error ? err.message : 'Failed to send reply via Gmail');
    } finally {
      setSendingId(null);
    }
  }

  async function handleActionDecision(actionId, approve) {
    setSavingId(actionId);
    setError('');
    try {
      const { action } = approve
        ? await approveAgentActionApi(actionId)
        : await rejectAgentActionApi(actionId);
      setActions((prev) => prev.map((a) => (a._id === actionId ? action : a)));
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update action approval');
    } finally {
      setSavingId(null);
    }
  }

  const filtered = drafts.filter((d) => {
    if (filter === 'all') return true;
    if (filter === 'pending') {
      return d.status === 'pending_approval' || d.status === 'draft';
    }
    return d.status === filter;
  });

  if (!isConnected) {
    return (
      <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center">
        <CheckSquare className="mx-auto h-8 w-8 text-[#C65D2E]" />
        <h3 className="mt-3 text-base font-semibold text-[#333333]">Approvals</h3>
        <p className="mt-1 text-sm text-[#333333]/70">
          Connect Gmail and generate reply drafts in My Inbox or Action Center to review and send them here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#333333]">Reply Draft Approvals</h2>
          <p className="mt-1 text-sm text-[#333333]/75">
            Review, edit, approve, or send AI-generated drafts. No email is ever sent without your explicit confirmation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#333333]/15 bg-[#F5ECDD] p-1 text-xs">
          {[
            { id: 'pending', label: 'Pending' },
            { id: 'approved', label: 'Approved' },
            { id: 'sent', label: 'Sent' },
            { id: 'discarded', label: 'Rejected' },
            { id: 'all', label: 'All' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-[#C65D2E] font-semibold text-[#F5ECDD]'
                  : 'text-[#333333]/75 hover:bg-[#F5ECDD] hover:text-[#333333]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!hasSendScope && (
        <div className="flex items-center gap-2 rounded-lg border border-[#C65D2E]/50 bg-[#F5ECDD] px-4 py-3 text-xs font-medium text-[#333333]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#C65D2E]" />
          <span>
            Gmail send permission (gmail.send) is not yet granted on the current token. Disconnect and reconnect Gmail in Settings to enable sending.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#C65D2E] bg-[#F5ECDD] px-4 py-3 text-sm font-medium text-[#333333]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#C65D2E]" />
          <span>{error}</span>
        </div>
      )}

      {successNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-4 py-3 text-sm font-medium text-[#333333]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#333333]" />
          <span>{successNotice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-12 text-sm text-[#333333]/70">
          <Loader2 className="h-4 w-4 animate-spin text-[#C65D2E]" />
          Loading drafts...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center text-sm text-[#333333]/70">
          No reply drafts in this view. Generate a reply draft from My Inbox or Action Center.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isEditing = editingId === item._id;
            const isSaving = savingId === item._id;
            const isSending = sendingId === item._id;

            return (
              <div
                key={item._id}
                className={`rounded-xl border bg-[#F5ECDD] p-5 ${
                  focusedDraftId === item._id
                    ? 'border-[#C65D2E] border-l-4 border-l-[#C65D2E]'
                    : 'border-[#333333]/15'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#333333]/12 pb-3">
                  <div>
                    <p className="text-xs text-[#333333]/75">
                      To:{' '}
                      <span className="font-semibold text-[#333333]">
                        {item.resolvedRecipient?.toHeader || item.emailId?.from || 'Unknown recipient'}
                      </span>{' '}
                      {item.resolvedRecipient?.source === 'reply-to' && (
                        <span className="rounded border border-[#333333]/25 bg-[#F5ECDD] px-1.5 py-0.5 text-[10px] font-medium text-[#333333]">
                          Reply-To
                        </span>
                      )}{' '}
                      · Re:{' '}
                      <span className="font-medium text-[#333333]">
                        {item.emailId?.subject || 'Original Email'}
                      </span>
                    </p>
                    {item.resolvedRecipient?.blockedReason && item.status !== 'sent' && (
                      <p className="mt-1 text-[11px] font-medium text-[#C65D2E]">
                        Send blocked: {item.resolvedRecipient.blockedReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[#333333]/15 bg-[#F5ECDD] px-2 py-0.5 text-[11px] font-medium text-[#333333]">
                      {item.tone}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                        item.status === 'sent'
                          ? 'bg-[#333333] text-[#F5ECDD] ring-[#333333]'
                          : item.status === 'approved'
                            ? 'bg-[#F5ECDD] text-[#333333] ring-[#C65D2E]'
                            : item.status === 'discarded'
                              ? 'bg-[#F5ECDD] text-[#333333]/65 ring-[#333333]/20'
                              : 'bg-[#C65D2E] text-[#F5ECDD] ring-[#C65D2E]'
                      }`}
                    >
                      {item.status === 'sent'
                        ? 'Sent Successfully'
                        : item.status === 'approved'
                          ? 'Approved — Ready to Send'
                          : item.status === 'discarded'
                            ? 'Rejected'
                            : 'Awaiting Approval'}
                    </span>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-4 space-y-3">
                    <input
                      type="text"
                      value={editSubject}
                      onChange={(e) => setEditSubject(e.target.value)}
                      className="w-full rounded-lg border border-[#333333]/20 bg-[#F5ECDD] px-3 py-2 text-sm text-[#333333] focus:border-[#333333] focus:outline-none"
                    />
                    <textarea
                      rows={6}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-lg border border-[#333333]/20 bg-[#F5ECDD] p-3 text-sm text-[#333333] focus:border-[#333333] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item._id)}
                        disabled={isSaving}
                        className="rounded-lg bg-[#C65D2E] px-3.5 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3.5 py-2 text-xs font-medium text-[#333333] hover:bg-[#F5ECDD]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <p className="text-sm font-semibold text-[#333333]">{item.subject}</p>
                    <div className="whitespace-pre-wrap rounded-lg border border-[#333333]/12 bg-[#F5ECDD] p-4 text-sm leading-relaxed text-[#333333]">
                      {item.draft}
                    </div>
                    {item.status === 'sent' && item.sentMessageId && (
                      <p className="text-xs font-medium text-[#333333]">
                        Sent via Gmail (Message ID: {item.sentMessageId}
                        {item.sentAt ? ` · ${new Date(item.sentAt).toLocaleString()}` : ''})
                      </p>
                    )}
                    {item.sendError && item.status !== 'sent' && (
                      <p className="text-xs font-medium text-[#C65D2E]">Last send error: {item.sendError}</p>
                    )}
                    {item.status !== 'sent' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          disabled={isSaving || isSending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#333333] px-3 py-1.5 text-xs font-semibold text-[#F5ECDD] hover:bg-[#333333]/90 disabled:opacity-60"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {(item.status === 'draft' || item.status === 'pending_approval') && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({ item, approveIfPending: true })
                            }
                            disabled={
                              isSaving ||
                              isSending ||
                              Boolean(item.resolvedRecipient?.blockedReason)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 py-1.5 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-50"
                          >
                            {isSending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {isSending ? 'Sending...' : 'Approve & Send'}
                          </button>
                        )}
                        {item.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({ item, approveIfPending: false })
                            }
                            disabled={
                              isSaving ||
                              isSending ||
                              Boolean(item.resolvedRecipient?.blockedReason)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 py-1.5 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-50"
                          >
                            {isSending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {isSending ? 'Sending...' : 'Send Approved Draft'}
                          </button>
                        )}
                        {item.status !== 'discarded' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item._id, 'discarded')}
                            disabled={isSaving || isSending}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3 py-1.5 text-xs font-semibold text-[#333333] hover:bg-[#F5ECDD] disabled:opacity-60"
                          >
                            <X className="h-3.5 w-3.5 text-[#C65D2E]" />
                            Reject
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#333333]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#333333]/25 bg-[#F5ECDD] p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#333333]">Confirm Email Send</h3>
            <p className="mt-1 text-xs text-[#333333]/75">
              Verify the sending account, resolved recipient, and reply content before sending.
            </p>
            <div className="mt-4 space-y-2 rounded-lg border border-[#333333]/15 bg-[#F5ECDD] p-3.5 text-xs">
              <p className="text-[#333333]/75">
                From (Connected Account):{' '}
                <span className="font-semibold text-[#333333]">
                  {authStatus?.account?.emailAddress || 'Connected Gmail'}
                </span>
              </p>
              <p className="text-[#333333]/75">
                To (Resolved Recipient):{' '}
                <span className="font-semibold text-[#333333]">
                  {confirmTarget.item.resolvedRecipient?.toHeader ||
                    confirmTarget.item.emailId?.from ||
                    'Unknown recipient'}
                </span>
              </p>
              <p className="text-[#333333]/75">
                Original Subject:{' '}
                <span className="text-[#333333]">
                  {confirmTarget.item.emailId?.subject || 'Original Email'}
                </span>
              </p>
              <p className="text-[#333333]/75">
                Reply Subject:{' '}
                <span className="font-semibold text-[#333333]">{confirmTarget.item.subject}</span>
              </p>
              <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#333333]/15 bg-[#F5ECDD] p-2.5 text-xs text-[#333333]">
                {confirmTarget.item.draft}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                disabled={Boolean(sendingId)}
                className="rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3.5 py-2 text-xs font-medium text-[#333333] hover:bg-[#F5ECDD] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                disabled={
                  Boolean(sendingId) ||
                  Boolean(confirmTarget.item.resolvedRecipient?.blockedReason)
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D2E] px-4 py-2 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-50"
              >
                {sendingId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sendingId ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {actions.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-semibold text-[#333333]">Agent Actions Queue</h3>
          {actions.map((act) => (
            <div
              key={act._id}
              className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#333333]">
                    {act.actionType} ·{' '}
                    <span className="font-normal text-[#333333]/75">
                      {act.emailId?.subject || 'Email'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#333333]/75">{act.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded border border-[#333333]/15 bg-[#F5ECDD] px-2 py-0.5 text-[#333333]">
                    Risk: {act.riskLevel}
                  </span>
                  <span className="rounded border border-[#333333]/25 bg-[#F5ECDD] px-2 py-0.5 font-medium text-[#333333]">
                    Approval: {act.approvalStatus}
                  </span>
                  <span className="rounded bg-[#C65D2E] px-2 py-0.5 font-semibold text-[#F5ECDD]">
                    Execution: {act.executionStatus}
                  </span>
                </div>
              </div>
              {act.approvalStatus === 'pending_approval' && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleActionDecision(act._id, true)}
                    disabled={savingId === act._id}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#C65D2E] px-3 py-1.5 text-xs font-semibold text-[#F5ECDD] hover:bg-[#C65D2E]/90 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleActionDecision(act._id, false)}
                    disabled={savingId === act._id}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#333333]/25 bg-[#F5ECDD] px-3 py-1.5 text-xs font-semibold text-[#333333] hover:bg-[#F5ECDD] disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5 text-[#C65D2E]" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
