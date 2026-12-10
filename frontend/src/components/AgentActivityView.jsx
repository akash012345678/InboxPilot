import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, XCircle, Loader2, AlertCircle } from 'lucide-react';
import { fetchAgentActivity } from '../api/aiClient';

function formatOp(action = '') {
  const labels = {
    gmail_sync: 'Gmail Synchronization',
    email_classify: 'Email Classification',
    email_summarize: 'Summary Extraction',
    reply_draft_generate: 'Reply Draft Generation',
    reply_draft_approved: 'Reply Draft Approved',
    reply_draft_rejected: 'Reply Draft Rejected',
    reply_sent: 'Reply Sent via Gmail',
    reply_send_failed: 'Reply Send Failed',
    decision_generated: 'AI Decision Generated',
    action_proposed: 'Agent Action Proposed',
    action_approved: 'Agent Action Approved',
    action_rejected: 'Agent Action Rejected',
    action_executed: 'Agent Action Executed',
    action_failed: 'Agent Action Failed',
  };
  return labels[action] || action.replace(/_/g, ' ');
}

/**
 * Chronological timeline of actual autonomous agent operations from AutomationLog.
 */
export default function AgentActivityView({ isConnected }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isConnected) {
      setLogs([]);
      return;
    }

    let cancelled = false;
    async function loadLogs() {
      setLoading(true);
      setError('');
      try {
        const res = await fetchAgentActivity(50);
        if (!cancelled) setLogs(res.logs || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load agent activity');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadLogs();
    return () => {
      cancelled = true;
    };
  }, [isConnected]);

  if (!isConnected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center">
        <Activity className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-3 text-base font-semibold text-white">Agent Activity</h3>
        <p className="mt-1 text-sm text-slate-400">
          Connect Gmail to view the chronological audit log of agent operations.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5">
        <h2 className="text-base font-semibold text-white">Agent Activity Timeline</h2>
        <p className="mt-1 text-sm text-slate-400">
          Auditable record of every sync, classification, summary extraction, and draft decision.
        </p>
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
          Loading activity timeline...
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center text-sm text-slate-400">
          No operations recorded yet.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5">
          <ol className="space-y-4">
            {logs.map((log) => {
              const ok = log.status === 'success';
              return (
                <li
                  key={log._id}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-800/70 bg-slate-950/60 p-4"
                >
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">
                          {formatOp(log.action)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${
                            ok
                              ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(log.executedAt).toLocaleString()}
                      </span>
                    </div>
                    {log.emailId?.subject && (
                      <p className="mt-1 text-xs text-indigo-300">
                        Email: {log.emailId.subject} ({log.emailId.from})
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">{log.details}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
