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
export default function ApprovalsView({ isConnected, authStatus, onRefreshStatus }) {
  const [drafts, setDrafts] = useState([]);
  const [actions, setActions] = useState([]);
  const [filter, setFilter] = useState('draft');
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
      await onRefreshStatus?.();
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

  const filtered = drafts.filter((d) => (filter === 'all' ? true : d.status === filter));

  if (!isConnected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center">
        <CheckSquare className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-3 text-base font-semibold text-white">Approvals</h3>
        <p className="mt-1 text-sm text-slate-400">
          Connect Gmail and generate reply drafts in My Inbox or Action Center to review and send them here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Reply Draft Approvals</h2>
          <p className="mt-1 text-sm text-slate-400">
            Review, edit, approve, or send AI-generated drafts. No email is ever sent without your explicit confirmation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
          {[
            { id: 'draft', label: 'Pending' },
            { id: 'approved', label: 'Approved' },
            { id: 'sent', label: 'Sent' },
            { id: 'discarded', label: 'Rejected' },
            { id: 'all', label: 'All' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!hasSendScope && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Gmail send permission (`gmail.send`) is not yet granted on the current token. Disconnect and reconnect Gmail in Settings to enable sending.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800/80 bg-[#0b1120] p-12 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading drafts...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center text-sm text-slate-400">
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
                className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div>
                    <p className="text-xs text-slate-400">
                      To:{' '}
                      <span className="font-medium text-slate-200">
                        {item.resolvedRecipient?.toHeader || item.emailId?.from || 'Unknown recipient'}
                      </span>{' '}
                      {item.resolvedRecipient?.source === 'reply-to' && (
                        <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300">
                          Reply-To
                        </span>
                      )}{' '}
                      · Re:{' '}
                      <span className="text-slate-300">
                        {item.emailId?.subject || 'Original Email'}
                      </span>
                    </p>
                    {item.resolvedRecipient?.blockedReason && item.status !== 'sent' && (
                      <p className="mt-1 text-[11px] text-rose-300">
                        Send blocked: {item.resolvedRecipient.blockedReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      {item.tone}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                        item.status === 'sent'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                          : item.status === 'approved'
                            ? 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30'
                            : item.status === 'discarded'
                              ? 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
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
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                    <textarea
                      rows={6}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-200"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item._id)}
                        disabled={isSaving}
                        className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <p className="text-sm font-medium text-white">{item.subject}</p>
                    <div className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm leading-relaxed text-slate-300">
                      {item.draft}
                    </div>
                    {item.status === 'sent' && item.sentMessageId && (
                      <p className="text-xs text-emerald-300">
                        Sent via Gmail (Message ID: {item.sentMessageId}
                        {item.sentAt ? ` · ${new Date(item.sentAt).toLocaleString()}` : ''})
                      </p>
                    )}
                    {item.sendError && item.status !== 'sent' && (
                      <p className="text-xs text-rose-300">Last send error: {item.sendError}</p>
                    )}
                    {item.status !== 'sent' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          disabled={isSaving || isSending}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {item.status === 'draft' && (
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
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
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
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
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
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                          >
                            <X className="h-3.5 w-3.5" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0b1120] p-6 shadow-xl">
            <h3 className="text-base font-semibold text-white">Confirm Email Send</h3>
            <p className="mt-1 text-xs text-slate-400">
              Verify the sending account, resolved recipient, and reply content before sending.
            </p>
            <div className="mt-4 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <p className="text-slate-400">
                From (Connected Account):{' '}
                <span className="font-medium text-slate-200">
                  {authStatus?.account?.emailAddress || 'Connected Gmail'}
                </span>
              </p>
              <p className="text-slate-400">
                To (Resolved Recipient):{' '}
                <span className="font-medium text-emerald-300">
                  {confirmTarget.item.resolvedRecipient?.toHeader ||
                    confirmTarget.item.emailId?.from ||
                    'Unknown recipient'}
                </span>
              </p>
              <p className="text-slate-400">
                Original Subject:{' '}
                <span className="text-slate-200">
                  {confirmTarget.item.emailId?.subject || 'Original Email'}
                </span>
              </p>
              <p className="text-slate-400">
                Reply Subject:{' '}
                <span className="font-medium text-white">{confirmTarget.item.subject}</span>
              </p>
              <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800/80 bg-slate-900/70 p-2.5 text-xs text-slate-300">
                {confirmTarget.item.draft}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                disabled={Boolean(sendingId)}
                className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-60"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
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
          <h3 className="text-sm font-semibold text-white">Agent Actions Queue</h3>
          {actions.map((act) => (
            <div
              key={act._id}
              className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-white">
                    {act.actionType} ·{' '}
                    <span className="text-slate-400">
                      {act.emailId?.subject || 'Email'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">{act.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                    Risk: {act.riskLevel}
                  </span>
                  <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-indigo-200">
                    Approval: {act.approvalStatus}
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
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
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleActionDecision(act._id, false)}
                    disabled={savingId === act._id}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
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
