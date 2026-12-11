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
      <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center">
        <Activity className="mx-auto h-8 w-8 text-[#C65D2E]" />
        <h3 className="mt-3 text-base font-semibold text-[#333333]">Agent Activity</h3>
        <p className="mt-1 text-sm text-[#333333]/70">
          Connect Gmail to view the chronological audit log of agent operations.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-5">
        <h2 className="text-base font-semibold text-[#333333]">Agent Activity Timeline</h2>
        <p className="mt-1 text-sm text-[#333333]/75">
          Auditable record of every sync, classification, decision, action, and sent reply.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#C65D2E] bg-[#F5ECDD] px-4 py-3 text-sm font-medium text-[#333333]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#C65D2E]" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-12 text-sm text-[#333333]/70">
          <Loader2 className="h-4 w-4 animate-spin text-[#C65D2E]" />
          Loading activity timeline...
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center text-sm text-[#333333]/70">
          No operations recorded yet.
        </div>
      ) : (
        <div className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6">
          <ol className="relative ml-3 space-y-5 border-l-2 border-[#333333]/15 pl-6">
            {logs.map((log) => {
              const ok = log.status === 'success';
              return (
                <li key={log._id} className="relative">
                  <span
                    className={`absolute -left-[31px] top-4 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-4 ring-[#F5ECDD] ${
                      ok ? 'bg-[#333333]' : 'bg-[#C65D2E]'
                    }`}
                  />
                  <div className="rounded-xl border border-[#333333]/12 bg-[#F5ECDD] p-4 transition-colors hover:border-[#333333]/35">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {ok ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#333333]" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-[#C65D2E]" />
                        )}
                        <span className="text-sm font-semibold text-[#333333]">
                          {formatOp(log.action)}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                            ok
                              ? 'bg-[#F5ECDD] text-[#333333] ring-[#333333]/25'
                              : 'bg-[#C65D2E] text-[#F5ECDD] ring-[#C65D2E]'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[#333333]/70">
                        {new Date(log.executedAt).toLocaleString()}
                      </span>
                    </div>
                    {log.emailId?.subject && (
                      <p className="mt-1.5 text-xs font-semibold text-[#333333]">
                        Email: {log.emailId.subject} ({log.emailId.from})
                      </p>
                    )}
                    <p className="mt-1 text-xs leading-relaxed text-[#333333]/80">{log.details}</p>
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
