import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Check,
  X,
  Edit3,
  Loader2,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  fetchReplyDrafts,
  updateReplyDraftApi,
  fetchAgentActions,
  approveAgentActionApi,
  rejectAgentActionApi,
} from '../api/aiClient';

/**
 * Human-in-the-loop Approvals interface for reviewing, editing, approving, or rejecting AI reply drafts.
 */
export default function ApprovalsView({ isConnected, onRefreshStatus }) {
  const [drafts, setDrafts] = useState([]);
  const [actions, setActions] = useState([]);
  const [filter, setFilter] = useState('draft');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [savingId, setSavingId] = useState(null);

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
    try {
      const { draft } = await updateReplyDraftApi(draftId, {
        subject: editSubject,
        draft: editBody,
      });
      setDrafts((prev) => prev.map((d) => (d._id === draftId ? draft : d)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update draft');
    } finally {
      setSavingId(null);
    }
  }

  async function handleStatusChange(draftId, status) {
    setSavingId(draftId);
    setError('');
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

  const filtered = drafts.filter((d) => (filter === 'all' ? true : d.status === filter));

  if (!isConnected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center">
        <CheckSquare className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-3 text-base font-semibold text-white">Approvals</h3>
        <p className="mt-1 text-sm text-slate-400">
          Connect Gmail and generate reply drafts in My Inbox or Action Center to review them here.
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
            Review, edit, approve, or reject AI-generated drafts. InboxPilot never sends emails automatically.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
          {[
            { id: 'draft', label: 'Pending' },
            { id: 'approved', label: 'Approved' },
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

      <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>
          Human-in-the-loop safeguard active: approving a draft marks it ready for you; automatic Gmail sending is disabled.
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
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

            return (
              <div
                key={item._id}
                className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div>
                    <p className="text-xs text-slate-400">
                      In reply to:{' '}
                      <span className="font-medium text-slate-200">
                        {item.emailId?.subject || 'Original Email'}
                      </span>{' '}
                      ({item.emailId?.from || 'Unknown sender'})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      {item.tone}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                        item.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                          : item.status === 'discarded'
                            ? 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                            : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
                      }`}
                    >
                      {item.status === 'draft'
                        ? 'Awaiting Approval'
                        : item.status === 'approved'
                          ? 'Approved (Not Sent)'
                          : 'Rejected'}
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
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {item.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(item._id, 'approved')}
                          disabled={isSaving}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {item.status !== 'discarded' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(item._id, 'discarded')}
                          disabled={isSaving}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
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
