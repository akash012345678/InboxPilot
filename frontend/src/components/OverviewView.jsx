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
      <section className="overflow-hidden rounded-xl border border-[#333333]/20 border-t-4 border-t-[#C65D2E] bg-[#F5ECDD] text-[#333333]">
        <div className="p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#C65D2E] text-[#F5ECDD]">
                <Bot className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#333333]/20 bg-[#F5ECDD] px-2.5 py-0.5 text-xs font-semibold text-[#333333]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isOnline ? 'bg-[#C65D2E]' : 'bg-[#333333]/50'
                      }`}
                    />
                    {isOnline ? 'API Online' : healthStatus === 'checking' ? 'Checking API' : 'API Offline'}
                  </span>
                  <span className="rounded-md border border-[#333333]/20 bg-[#F5ECDD] px-2.5 py-0.5 text-xs font-medium text-[#333333]/80">
                    Automation: Manual (Not Started)
                  </span>
                </div>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#333333] sm:text-3xl">
                  InboxPilot Command Centre
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#333333]/80">
                  {gmailConnected
                    ? `Connected to ${gmailEmail} · Last sync: ${formatDateTime(lastSyncedAt)}`
                    : 'Connect your testing Gmail account to start autonomous understanding, triage, and approval workflows.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
              {gmailConnected ? (
                <>
                  <button
                    type="button"
                    onClick={onSync}
                    disabled={syncing}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C65D2E] px-5 text-sm font-semibold text-[#F5ECDD] transition-colors hover:bg-[#C65D2E]/90 disabled:opacity-60"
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
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#333333]/25 bg-[#333333] px-4 text-sm font-semibold text-[#F5ECDD] transition-colors hover:bg-[#333333]/90"
                  >
                    Open My Inbox
                    <ArrowRight className="h-4 w-4 text-[#C65D2E]" />
                  </button>
                </>
              ) : (
                <a
                  href={getGoogleAuthStartUrl()}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C65D2E] px-5 text-sm font-semibold text-[#F5ECDD] transition-colors hover:bg-[#C65D2E]/90"
                >
                  <Mail className="h-4 w-4" />
                  Connect Gmail
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#333333]/15 bg-[#333333]/[0.03] px-6 py-3 text-xs text-[#333333]/80 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <span>Model: {healthData?.aiConfigured ? healthData.aiModel : 'Not Configured'}</span>
            <span className="hidden sm:inline">·</span>
            <span>Safety: Human approval required before sending</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('action-center')}
            className="inline-flex items-center gap-1 font-semibold text-[#C65D2E] transition-colors hover:text-[#333333]"
          >
            Review Action Queue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {overviewError && (
        <div className="rounded-lg border border-[#C65D2E] bg-[#C65D2E]/10 px-4 py-3 text-sm font-medium text-[#333333]">
          {overviewError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total Emails Received"
          value={overviewLoading ? '...' : metrics.totalEmails}
          icon={Mail}
          accent="lavender"
        />
        <MetricCard
          label="Emails Analyzed"
          value={overviewLoading ? '...' : metrics.emailsAnalyzedCount}
          icon={Sparkles}
          accent="lavender"
        />
        <MetricCard
          label="Pending Analysis"
          value={overviewLoading ? '...' : metrics.pendingAnalysisCount}
          icon={Activity}
          accent="silver"
        />
        <MetricCard
          label="Attention Required"
          value={overviewLoading ? '...' : metrics.attentionRequiredCount}
          icon={AlertTriangle}
          accent="mocha"
        />
        <MetricCard
          label="Drafts Awaiting Approval"
          value={overviewLoading ? '...' : metrics.draftsAwaitingApprovalCount}
          icon={FileText}
          accent="mocha"
        />
        <MetricCard
          label="Drafts Approved"
          value={overviewLoading ? '...' : metrics.draftsApprovedCount}
          subtitle={
            overviewLoading
              ? ''
              : `${metrics.draftsApprovedDistinctEmails || 0} distinct email(s) · Ready to send`
          }
          icon={CheckCircle2}
          accent="lavender"
        />
        <MetricCard
          label="Actions Executed"
          value={overviewLoading ? '...' : metrics.actionsExecutedCount}
          subtitle="Internal & sent actions"
          icon={ShieldCheck}
          accent="lavender"
        />
        <MetricCard
          label="Upcoming Follow-ups"
          value={overviewLoading ? '...' : metrics.upcomingFollowupsCount}
          icon={CalendarClock}
          accent="silver"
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
        <section className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#333333]/15 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#333333]">
                Your Attention Required
              </h3>
              <p className="mt-0.5 text-xs text-[#333333]/75">
                Urgent emails needing human review, confirmation, or reply drafting.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('action-center')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/20 bg-[#F5ECDD] px-3 py-1.5 text-xs font-semibold text-[#333333] transition-colors hover:border-[#C65D2E] hover:text-[#C65D2E]"
            >
              Action Center
              <ArrowRight className="h-3.5 w-3.5 text-[#C65D2E]" />
            </button>
          </div>

          {!gmailConnected ? (
            <div className="py-12 text-center text-sm text-[#333333]/70">
              Connect Gmail in Settings or above to identify emails requiring your attention.
            </div>
          ) : overviewLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#333333]/70">
              <Loader2 className="h-4 w-4 animate-spin text-[#C65D2E]" />
              Loading attention queue...
            </div>
          ) : attentionEmails.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#333333]/70">
              No urgent or reply-pending emails found right now.
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {attentionEmails.map((email) => (
                <li key={email._id}>
                  <button
                    type="button"
                    onClick={() => onOpenEmail(email._id)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg border border-[#333333]/15 border-l-4 bg-[#F5ECDD] p-3.5 text-left transition-colors hover:bg-[#333333]/[0.03] ${
                      email.priority === 'High' || email.requiresReply
                        ? 'border-l-[#C65D2E]'
                        : 'border-l-[#333333]/35'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!email.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#C65D2E]" />
                        )}
                        <p className="truncate text-sm font-semibold text-[#333333]">
                          {email.subject}
                        </p>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-[#333333]/80">
                        {email.from}
                      </p>
                      {email.classificationReason && (
                        <p className="mt-1.5 line-clamp-1 text-xs text-[#333333]/70">
                          {email.classificationReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                          email.priority === 'High'
                            ? 'bg-[#C65D2E] text-[#F5ECDD]'
                            : 'border border-[#333333]/20 bg-[#F5ECDD] text-[#333333]'
                        }`}
                      >
                        {email.priority}
                      </span>
                      <span className="text-xs font-medium text-[#333333]/75">
                        {email.requiresReply ? 'Reply needed' : email.category}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#333333]/15 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#333333]">Agent Activity</h3>
              <p className="mt-0.5 text-xs text-[#333333]/75">
                Recent operations recorded in MongoDB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agent-activity')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/20 bg-[#F5ECDD] px-3 py-1.5 text-xs font-semibold text-[#333333] transition-colors hover:border-[#C65D2E] hover:text-[#C65D2E]"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5 text-[#C65D2E]" />
            </button>
          </div>

          {!gmailConnected ? (
            <div className="py-12 text-center text-sm text-[#333333]/70">
              Activity logs will appear once Gmail is connected and synchronized.
            </div>
          ) : overviewLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#333333]/70">
              <Loader2 className="h-4 w-4 animate-spin text-[#C65D2E]" />
              Loading recent activity...
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#333333]/70">
              No agent activity recorded yet.
            </div>
          ) : (
            <ol className="relative mt-5 ml-3 space-y-4 border-l-2 border-[#333333]/20 pl-5">
              {recentActivity.map((log) => (
                <li key={log._id} className="relative">
                  <span
                    className={`absolute -left-[27px] top-1.5 flex h-3 w-3 rounded-full ring-4 ring-[#F5ECDD] ${
                      log.status === 'success' ? 'bg-[#333333]' : 'bg-[#C65D2E]'
                    }`}
                  />
                  <div className="rounded-lg border border-[#333333]/15 bg-[#F5ECDD] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#333333]">
                        {formatActionLabel(log.action)}
                      </span>
                      <span className="text-[11px] font-medium text-[#333333]/65">
                        {formatDateTime(log.executedAt)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#333333]/80">
                      {log.emailId?.subject || log.details}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function MetricCard({ label, value, subtitle = '', icon: Icon, accent }) {
  const accentStyles = {
    lavender: 'bg-[#333333]/10 text-[#333333] ring-[#333333]/15',
    mocha: 'bg-[#C65D2E] text-[#F5ECDD] ring-[#C65D2E]',
    silver: 'bg-[#333333] text-[#F5ECDD] ring-[#333333]',
  }[accent || 'lavender'];

  return (
    <div className="rounded-xl border border-[#333333]/15 bg-[#F5ECDD] p-5 transition-colors hover:border-[#C65D2E]/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#333333]/75">
          {label}
        </span>
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${accentStyles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-3.5 text-3xl font-bold tracking-tight tabular-nums text-[#333333]">
        {value}
      </p>
      {subtitle && <p className="mt-1.5 text-xs text-[#333333]/70">{subtitle}</p>}
    </div>
  );
}

function InfraPill({ icon: Icon, label, value, ok }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#333333]/15 bg-[#F5ECDD] px-4 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#333333]/10 text-[#333333]">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#333333]/65">
            {label}
          </p>
          <p className="truncate text-xs font-semibold text-[#333333]">{value}</p>
        </div>
      </div>
      <span
        className={`ml-2 h-2.5 w-2.5 shrink-0 rounded-full ${
          ok ? 'bg-[#333333]' : 'bg-[#C65D2E]'
        }`}
      />
    </div>
  );
}
