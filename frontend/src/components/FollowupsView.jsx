import { useEffect, useState } from 'react';
import { CalendarClock, Loader2, AlertCircle, ArrowRight, Clock } from 'lucide-react';
import { fetchFollowups } from '../api/aiClient';

const DATE_TYPE_STYLES = {
  deadline: 'border-rose-500/30 bg-rose-500/15 text-rose-200',
  interview: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-200',
  meeting: 'border-amber-500/30 bg-amber-500/15 text-amber-200',
  appointment: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200',
  event: 'border-slate-700 bg-slate-800 text-slate-200',
};

/**
 * Displays deduplicated follow-ups ONLY for explicitly extracted dates from email content,
 * plus pending responses separately. Never treats receivedAt as a deadline.
 */
export default function FollowupsView({ isConnected, onOpenEmail }) {
  const [data, setData] = useState({ followups: [], pendingReplies: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isConnected) {
      setData({ followups: [], pendingReplies: [] });
      return;
    }

    let cancelled = false;
    async function loadFollowups() {
      setLoading(true);
      setError('');
      try {
        const res = await fetchFollowups();
        if (!cancelled) {
          setData({
            followups: res.followups || [],
            pendingReplies: res.pendingReplies || [],
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load follow-ups');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFollowups();
    return () => {
      cancelled = true;
    };
  }, [isConnected]);

  if (!isConnected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1120] p-12 text-center">
        <CalendarClock className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-3 text-base font-semibold text-white">Follow-ups</h3>
        <p className="mt-1 text-sm text-slate-400">
          Connect Gmail and summarize emails to track extracted dates, deadlines, and pending responses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5">
        <h2 className="text-base font-semibold text-white">Follow-ups &amp; Deadlines</h2>
        <p className="mt-1 text-sm text-slate-400">
          Deduplicated dates, deadlines, and scheduled events explicitly found in email content (received timestamps are never treated as deadlines).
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
          Loading extracted follow-ups...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5">
            <h3 className="text-sm font-semibold text-white">
              Extracted Dates &amp; Scheduled Events
            </h3>
            {data.followups.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-400">
                No explicit dates or deadlines found in summarized emails.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.followups.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border border-slate-800/70 bg-slate-950/60 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            DATE_TYPE_STYLES[item.eventType || item.dateType] ||
                            DATE_TYPE_STYLES.event
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {item.date}
                          {item.time ? ` · ${item.time}` : ''}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-300">
                          {item.eventType || item.dateType}
                        </span>
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          {item.trackingStatus || 'Upcoming'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenEmail(item.emailId)}
                        className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                      >
                        Open <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    <p className="mt-2.5 text-sm font-semibold text-white">
                      {item.eventTitle || item.action}
                    </p>
                    {item.eventTitle && item.action && item.eventTitle !== item.action && (
                      <p className="mt-0.5 text-xs text-indigo-300">{item.action}</p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      From: {item.emailSubject} ({item.emailFrom})
                    </p>
                    {item.sourceContext && (
                      <p className="mt-2 rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs italic text-slate-300">
                        &ldquo;{item.sourceContext}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5">
            <h3 className="text-sm font-semibold text-white">Pending Responses</h3>
            {data.pendingReplies.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-400">
                No emails currently flagged as awaiting a response.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.pendingReplies.map((email) => (
                  <button
                    key={email._id}
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-800/70 bg-slate-950/60 p-4 text-left transition-colors hover:border-indigo-500/30"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{email.subject}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{email.from}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {email.classificationReason}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300 ring-1 ring-amber-500/30">
                      Reply Needed
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
