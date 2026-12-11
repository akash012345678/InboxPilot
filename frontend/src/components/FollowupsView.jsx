import { useEffect, useState } from 'react';
import { CalendarClock, Loader2, AlertCircle, ArrowRight, Clock } from 'lucide-react';
import { fetchFollowups } from '../api/aiClient';

const DATE_TYPE_STYLES = {
  deadline: 'border-[#C65D2E] bg-[#C65D2E] text-[#F5ECDD]',
  interview: 'border-[#333333] bg-[#333333] text-[#F5ECDD]',
  meeting: 'border-[#333333]/25 bg-[#F5ECDD] text-[#333333]',
  appointment: 'border-[#333333]/25 bg-[#F5ECDD] text-[#333333]',
  event: 'border-[#333333]/20 bg-[#F5ECDD] text-[#333333]',
};

/**
 * Displays deduplicated follow-ups ONLY for explicitly extracted dates from email content,
 * plus pending responses separately.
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
      <div className="rounded-xl border border-dashed border-[#333333]/25 bg-[#F5ECDD] p-12 text-center">
        <CalendarClock className="mx-auto h-8 w-8 text-[#C65D2E]" />
        <h3 className="mt-3 text-base font-semibold text-[#333333]">Follow-ups</h3>
        <p className="mt-1 text-sm text-[#333333]/70">
          Connect Gmail and summarize emails to track extracted dates, deadlines, and pending responses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6">
        <h2 className="text-lg font-bold tracking-tight text-[#333333]">Follow-ups &amp; Deadlines</h2>
        <p className="mt-1 text-sm text-[#333333]/75">
          Deduplicated dates, deadlines, and scheduled events explicitly found in email content.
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
          Loading extracted follow-ups...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-5">
            <h3 className="text-sm font-semibold text-[#333333]">
              Upcoming Events &amp; Deadlines
            </h3>
            {data.followups.length === 0 ? (
              <p className="mt-6 text-center text-sm text-[#333333]/70">
                No explicit dates or deadlines found in summarized emails.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.followups.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-[#333333]/12 bg-[#F5ECDD] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                            DATE_TYPE_STYLES[item.eventType || item.dateType] ||
                            DATE_TYPE_STYLES.event
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {item.date}
                          {item.time ? ` · ${item.time}` : ''}
                        </span>
                        <span className="rounded border border-[#333333]/15 bg-[#F5ECDD] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#333333]">
                          {item.eventType || item.dateType}
                        </span>
                        <span className="rounded border border-[#C65D2E]/45 bg-[#F5ECDD] px-2 py-0.5 text-[10px] font-semibold text-[#333333]">
                          {item.trackingStatus || 'Upcoming'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenEmail(item.emailId)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#333333] hover:text-[#C65D2E]"
                      >
                        Open <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    <p className="mt-2.5 text-sm font-semibold text-[#333333]">
                      {item.eventTitle || item.action}
                    </p>
                    {item.eventTitle && item.action && item.eventTitle !== item.action && (
                      <p className="mt-0.5 text-xs font-medium text-[#333333]">{item.action}</p>
                    )}
                    <p className="mt-1 text-xs text-[#333333]/75">
                      From: {item.emailSubject} ({item.emailFrom})
                    </p>
                    {item.sourceContext && (
                      <p className="mt-2 rounded-lg border border-[#333333]/12 bg-[#F5ECDD] px-3 py-2 text-xs italic text-[#333333]/80">
                        &ldquo;{item.sourceContext}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-5">
            <h3 className="text-sm font-semibold text-[#333333]">Pending Responses</h3>
            {data.pendingReplies.length === 0 ? (
              <p className="mt-6 text-center text-sm text-[#333333]/70">
                No emails currently flagged as awaiting a response.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.pendingReplies.map((email) => (
                  <button
                    key={email._id}
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className="flex w-full items-start justify-between gap-3 rounded-lg border border-[#333333]/12 bg-[#F5ECDD] p-4 text-left transition-colors hover:border-[#333333]/45"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#333333]">{email.subject}</p>
                      <p className="mt-0.5 truncate text-xs text-[#333333]/80">{email.from}</p>
                      <p className="mt-1 text-xs text-[#333333]/65">
                        {email.classificationReason}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#C65D2E] px-2 py-0.5 text-[10px] font-semibold text-[#F5ECDD]">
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
