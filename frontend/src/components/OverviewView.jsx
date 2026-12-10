import {
  Bot,
  Mail,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  FileText,
  CalendarClock,
  ArrowRight,
  Activity,
  ShieldCheck,
  Sparkles,
  Database,
  Loader2,
} from 'lucide-react';
import { getGoogleAuthStartUrl } from '../api/aiClient';

function formatDateTime(value) {
  if (!value) return 'Never';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString();
}

function formatActionLabel(action = '') {
  const map = {
    gmail_sync: 'Inbox Synchronized',
    email_classify: 'Email Classified',
    email_summarize: 'Information Extracted',
    reply_draft_generate: 'Reply Draft Generated',
    reply_draft_approved: 'Draft Approved',
    reply_draft_rejected: 'Draft Rejected',
    reply_sent: 'Reply Sent',
    reply_send_failed: 'Reply Send Failed',
    decision_generated: 'Decision Generated',
    action_proposed: 'Action Proposed',
    action_approved: 'Action Approved',
    action_rejected: 'Action Rejected',
    action_executed: 'Action Executed',
    action_failed: 'Action Failed',
  };
  return map[action] || action.replace(/_/g, ' ');
}

/**
 * AI Agent Overview page backed by live health, Gmail, MongoDB, and AutomationLog data.
 */
export default function OverviewView({
  healthStatus,
  healthData,
  authStatus,
  overviewData,
  overviewLoading,
  overviewError,
  onSync,
  syncing,
  onNavigate,
  onOpenEmail,
}) {
  const isOnline = healthStatus === 'online';
  const gmailConnected = Boolean(authStatus?.connected || healthData?.gmailConnected);
  const gmailEmail = authStatus?.account?.emailAddress || healthData?.gmailEmail;
  const lastSyncedAt = authStatus?.account?.lastSyncedAt || healthData?.lastSyncedAt;
  const metrics = overviewData?.metrics || {
    totalEmails: healthData?.totalSyncedEmails || 0,
    emailsAnalyzedCount: 0,
    pendingAnalysisCount: 0,
    attentionRequiredCount: 0,
    draftsAwaitingApprovalCount: 0,
    draftsApprovedCount: 0,
    draftsApprovedDistinctEmails: 0,
    actionsExecutedCount: 0,
    upcomingFollowupsCount: 0,
  };
  const attentionEmails = overviewData?.attentionEmails || [];
  const recentActivity = overviewData?.recentActivity || [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-semibold text-white">
                  InboxPilot Control Center
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                    isOnline
                      ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                      : healthStatus === 'checking'
                        ? 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
                        : 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                  }`}
                >
                  {isOnline ? 'API Online' : healthStatus === 'checking' ? 'Checking' : 'API Offline'}
                </span>
                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 ring-1 ring-slate-700">
                  Automation: Manual (Not Started)
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {gmailConnected
                  ? `Connected to ${gmailEmail} · Last sync: ${formatDateTime(lastSyncedAt)}`
                  : 'Connect your testing Gmail account to start autonomous understanding and triage.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {gmailConnected ? (
              <>
                <button
                  type="button"
                  onClick={onSync}
                  disabled={syncing}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
                >
                  {syncing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {syncing ? 'Syncing Inbox...' : 'Sync Inbox'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('my-inbox')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
                >
                  Open My Inbox
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <a
                href={getGoogleAuthStartUrl()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
              >
                <Mail className="h-4 w-4" />
                Connect Gmail
              </a>
            )}
          </div>
        </div>
      </div>

      {overviewError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {overviewError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total Emails Received"
          value={overviewLoading ? '...' : metrics.totalEmails}
          icon={Mail}
          accent="indigo"
        />
        <MetricCard
          label="Emails Analyzed"
          value={overviewLoading ? '...' : metrics.emailsAnalyzedCount}
          icon={Sparkles}
          accent="emerald"
        />
        <MetricCard
          label="Pending Analysis"
          value={overviewLoading ? '...' : metrics.pendingAnalysisCount}
          icon={Activity}
          accent="amber"
        />
        <MetricCard
          label="Attention Required"
          value={overviewLoading ? '...' : metrics.attentionRequiredCount}
          icon={AlertTriangle}
          accent="rose"
        />
        <MetricCard
          label="Drafts Awaiting Approval"
          value={overviewLoading ? '...' : metrics.draftsAwaitingApprovalCount}
          icon={FileText}
          accent="amber"
        />
        <MetricCard
          label="Drafts Approved"
          value={overviewLoading ? '...' : metrics.draftsApprovedCount}
          subtitle={
            overviewLoading
              ? ''
              : `${metrics.draftsApprovedDistinctEmails || 0} distinct email(s) · Not sent`
          }
          icon={CheckCircle2}
          accent="indigo"
        />
        <MetricCard
          label="Actions Executed"
          value={overviewLoading ? '...' : metrics.actionsExecutedCount}
          subtitle="Sent / applied actions"
          icon={ShieldCheck}
          accent="emerald"
        />
        <MetricCard
          label="Upcoming Follow-ups"
          value={overviewLoading ? '...' : metrics.upcomingFollowupsCount}
          icon={CalendarClock}
          accent="indigo"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfraPill
          icon={ShieldCheck}
          label="Backend API"
          value={isOnline ? 'Online' : healthStatus === 'checking' ? 'Checking' : 'Offline'}
          ok={isOnline}
        />
        <InfraPill
          icon={Sparkles}
          label="Gemini AI"
          value={healthData?.aiConfigured ? healthData.aiModel : 'Not Configured'}
          ok={Boolean(healthData?.aiConfigured)}
        />
        <InfraPill
          icon={Mail}
          label="Gmail Connection"
          value={gmailConnected ? gmailEmail : 'Not Connected'}
          ok={gmailConnected}
        />
        <InfraPill
          icon={Database}
          label="Automation Scheduler"
          value="Manual (Not Started)"
          ok={false}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Your Attention Required
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                High-priority messages or emails expecting a human response.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('action-center')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Action Center
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!gmailConnected ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Connect Gmail in Settings or above to identify emails requiring your attention.
            </div>
          ) : overviewLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading attention queue...
            </div>
          ) : attentionEmails.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No urgent or reply-pending emails found right now.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-800/70">
              {attentionEmails.map((email) => (
                <li key={email._id}>
                  <button
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-900/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!email.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-400" />
                        )}
                        <p className="truncate text-sm font-medium text-white">
                          {email.subject}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{email.from}</p>
                      {email.classificationReason && (
                        <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                          {email.classificationReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${
                          email.priority === 'High'
                            ? 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                            : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
                        }`}
                      >
                        {email.priority}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {email.requiresReply ? 'Reply needed' : email.category}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
            <div>
              <h3 className="text-sm font-semibold text-white">Agent Activity</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Recent autonomous operations recorded in MongoDB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agent-activity')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!gmailConnected ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Activity logs will appear once Gmail is connected and synchronized.
            </div>
          ) : overviewLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading recent activity...
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No agent activity recorded yet.
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {recentActivity.map((log) => (
                <li
                  key={log._id}
                  className="flex items-start gap-3 rounded-xl border border-slate-800/60 bg-slate-950/50 p-3"
                >
                  <Activity
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      log.status === 'success' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200">
                        {formatActionLabel(log.action)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {formatDateTime(log.executedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {log.emailId?.subject || log.details}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function MetricCard({ label, value, subtitle = '', icon: Icon, accent }) {
  const accentStyles = {
    indigo: 'bg-indigo-500/15 text-indigo-400 ring-indigo-500/30',
    emerald: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-400 ring-amber-500/30',
    rose: 'bg-rose-500/15 text-rose-400 ring-rose-500/30',
  }[accent || 'indigo'];

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-4 transition-colors hover:border-slate-700/80">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <div className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${accentStyles}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-white">{value}</p>
      {subtitle && <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>}
    </div>
  );
}

function InfraPill({ icon: Icon, label, value, ok }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#0b1120] px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0 text-slate-400" />
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
          <p className="truncate text-xs font-medium text-slate-200">{value}</p>
        </div>
      </div>
      <span
        className={`ml-2 h-2 w-2 shrink-0 rounded-full ${
          ok ? 'bg-emerald-400' : 'bg-slate-600'
        }`}
      />
    </div>
  );
}
