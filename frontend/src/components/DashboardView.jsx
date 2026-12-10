import {
  ShieldCheck,
  Sparkles,
  Inbox,
  Tags,
  Reply,
  History,
  Settings,
  Database,
  Mail,
  ArrowRight,
} from 'lucide-react';
import EmailWorkspace from './EmailWorkspace';
import SmartInboxView from './SmartInboxView';
import { getGoogleAuthStartUrl } from '../api/aiClient';

const SECTION_DETAILS = {
  overview: {
    heading: 'Autonomous Email Control Center',
    description:
      'Monitor system readiness, Gemini AI status, and test classification, summarization, and smart reply workflows.',
    icon: ShieldCheck,
  },
  'smart-inbox': {
    heading: 'Smart Inbox',
    description:
      'Prioritized email stream synchronized from your connected Gmail account and analyzed by Gemini.',
    icon: Inbox,
  },
  categories: {
    heading: 'Email Classification',
    description:
      'Classify emails into Job, Personal, Promotion, Important, or Other with priority and sentiment analysis.',
    icon: Tags,
    workspaceMode: 'classify',
  },
  'ai-summaries': {
    heading: 'AI Summaries',
    description:
      'Extract a concise summary, key points, dates/deadlines, and required actions using Gemini.',
    icon: Sparkles,
    workspaceMode: 'summarize',
  },
  'smart-replies': {
    heading: 'Smart Replies',
    description:
      'Generate contextual draft replies in Professional, Friendly, Formal, or Concise tones.',
    icon: Reply,
    workspaceMode: 'reply',
  },
  'automation-history': {
    heading: 'Automation History',
    description:
      'Audit log of autonomous actions, labels applied, and drafts created.',
    icon: History,
    emptyTitle: 'No Automation Runs Recorded',
    emptyDescription:
      'Automation logs will appear here once Gmail sync and MongoDB persistence are connected.',
  },
  settings: {
    heading: 'Settings',
    description:
      'Manage backend environment configuration and integration readiness.',
    icon: Settings,
    emptyTitle: 'Backend Environment Configuration',
    emptyDescription:
      'API keys are stored exclusively in backend/.env and are never exposed to the browser.',
  },
};

/**
 * Render the active dashboard section with live AI tools and integration status cards.
 */
export default function DashboardView({
  activeSection,
  onSelectSection,
  healthData,
  healthStatus,
  healthError,
  authStatus,
  oauthNotice,
  onClearOauthNotice,
  onRefreshStatus,
  emailSubject,
  emailBody,
  onSubjectChange,
  onBodyChange,
}) {
  const section = SECTION_DETAILS[activeSection] || SECTION_DETAILS.overview;
  const SectionIcon = section.icon;
  const aiReady = Boolean(healthData?.aiConfigured);
  const gmailCard = getGmailCardProps({ healthStatus, healthData, authStatus });
  const mongoStatus = getMongoCardProps({ healthStatus, healthData, healthError });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/30 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-white">{section.heading}</h2>
            <p className="mt-1 text-sm text-slate-400">{section.description}</p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
            <SectionIcon className="h-5 w-5" />
          </div>
        </div>
      </div>

      {activeSection === 'overview' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatusCard
              title="Backend API"
              value={
                healthStatus === 'online'
                  ? 'Healthy'
                  : healthStatus === 'checking'
                    ? 'Checking'
                    : 'Unreachable'
              }
              detail={
                healthStatus === 'offline'
                  ? healthError || 'GET /api/health failed'
                  : healthData?.service
                    ? `${healthData.service} · uptime ${healthData.uptimeSeconds}s`
                    : 'GET /api/health'
              }
              icon={ShieldCheck}
              accent={
                healthStatus === 'online'
                  ? 'emerald'
                  : healthStatus === 'checking'
                    ? 'amber'
                    : 'rose'
              }
              badgeLabel={
                healthStatus === 'online'
                  ? 'Ready'
                  : healthStatus === 'checking'
                    ? 'Loading'
                    : 'Error'
              }
            />
            <StatusCard
              title="Gemini AI Engine"
              value={
                healthStatus === 'checking'
                  ? 'Checking'
                  : healthStatus === 'offline'
                    ? 'Unavailable'
                    : aiReady
                      ? 'Configured'
                      : 'Not Configured'
              }
              detail={
                healthStatus === 'checking'
                  ? 'Checking AI status'
                  : healthStatus === 'offline'
                    ? healthError || 'Health check failed'
                    : aiReady
                      ? `Model: ${healthData?.aiModel || 'gemini-2.5-flash'}`
                      : 'Set GEMINI_API_KEY in backend/.env'
              }
              icon={Sparkles}
              accent={
                healthStatus === 'online' && aiReady
                  ? 'emerald'
                  : healthStatus === 'checking'
                    ? 'amber'
                    : healthStatus === 'offline'
                      ? 'rose'
                      : 'slate'
              }
              badgeLabel={
                healthStatus === 'online' && aiReady
                  ? 'Ready'
                  : healthStatus === 'checking'
                    ? 'Loading'
                    : healthStatus === 'offline'
                      ? 'Error'
                      : 'Pending'
              }
            />
            <StatusCard
              title="Gmail OAuth 2.0"
              value={gmailCard.value}
              detail={gmailCard.detail}
              icon={Mail}
              accent={gmailCard.accent}
              badgeLabel={gmailCard.badgeLabel}
              action={
                healthStatus === 'online' && !gmailCard.connected ? (
                  <a
                    href={getGoogleAuthStartUrl()}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    Connect Gmail
                    <ArrowRight className="h-3 w-3" />
                  </a>
                ) : null
              }
            />
            <StatusCard
              title="MongoDB Store"
              value={mongoStatus.value}
              detail={mongoStatus.detail}
              icon={Database}
              accent={mongoStatus.accent}
              badgeLabel={mongoStatus.badgeLabel}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <QuickActionCard
              icon={Tags}
              title="Classify Email"
              description="Categorize emails and detect priority, sentiment, and reply needs."
              onClick={() => onSelectSection('categories')}
            />
            <QuickActionCard
              icon={Sparkles}
              title="Summarize Thread"
              description="Extract key takeaways, deadlines, and required actions."
              onClick={() => onSelectSection('ai-summaries')}
            />
            <QuickActionCard
              icon={Reply}
              title="Generate Smart Reply"
              description="Draft contextual replies in Professional, Friendly, Formal, or Concise tones."
              onClick={() => onSelectSection('smart-replies')}
            />
          </div>
        </>
      )}

      {activeSection === 'smart-inbox' && (
        <SmartInboxView
          authStatus={authStatus}
          oauthNotice={oauthNotice}
          onClearOauthNotice={onClearOauthNotice}
          onRefreshStatus={onRefreshStatus}
        />
      )}

      {section.workspaceMode && (
        <EmailWorkspace
          mode={section.workspaceMode}
          subject={emailSubject}
          body={emailBody}
          onSubjectChange={onSubjectChange}
          onBodyChange={onBodyChange}
        />
      )}

      {!section.workspaceMode && activeSection !== 'overview' && activeSection !== 'smart-inbox' && (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-300">
            <SectionIcon className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            {section.emptyTitle}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            {section.emptyDescription}
          </p>
        </div>
      )}
    </div>
  );
}

const STATUS_BADGE_CLASSES = {
  emerald: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  slate: 'bg-slate-800 text-slate-300 ring-slate-700',
};

function getGmailCardProps({ healthStatus, healthData, authStatus }) {
  if (healthStatus === 'checking') {
    return {
      connected: false,
      value: 'Checking...',
      detail: 'Checking Gmail status',
      accent: 'amber',
      badgeLabel: 'Loading',
    };
  }

  if (healthStatus === 'offline') {
    return {
      connected: false,
      value: 'Unavailable',
      detail: 'Backend unreachable',
      accent: 'rose',
      badgeLabel: 'Error',
    };
  }

  const connected = Boolean(authStatus?.connected || healthData?.gmailConnected);
  const email = authStatus?.account?.emailAddress || healthData?.gmailEmail;

  if (connected) {
    return {
      connected: true,
      value: 'Connected',
      detail: email || 'Gmail OAuth active',
      accent: 'emerald',
      badgeLabel: 'Ready',
    };
  }

  return {
    connected: false,
    value: 'Not Connected',
    detail: 'Read-only OAuth 2.0 ready',
    accent: 'slate',
    badgeLabel: 'Pending',
  };
}

function getMongoCardProps({ healthStatus, healthData, healthError }) {
  if (healthStatus === 'checking') {
    return {
      value: 'Checking...',
      detail: 'Checking MongoDB status',
      accent: 'amber',
      badgeLabel: 'Loading',
    };
  }

  if (healthStatus === 'offline') {
    return {
      value: 'Error',
      detail: healthError || 'Unable to verify database status',
      accent: 'rose',
      badgeLabel: 'Error',
    };
  }

  const dbConnected = Boolean(healthData?.dbConnected);
  const totalSynced = Number(healthData?.totalSyncedEmails || 0);
  const lastSynced = healthData?.lastSyncedAt
    ? new Date(healthData.lastSyncedAt).toLocaleString()
    : 'Never';

  return dbConnected
    ? {
        value: 'Connected',
        detail: `${totalSynced} synced · Last: ${lastSynced}`,
        accent: 'emerald',
        badgeLabel: 'Ready',
      }
    : {
        value: 'Disconnected',
        detail: 'Database connection inactive',
        accent: 'rose',
        badgeLabel: 'Offline',
      };
}

function StatusCard({ title, value, detail, icon: Icon, accent, badgeLabel, action = null }) {
  const badgeClass = STATUS_BADGE_CLASSES[accent] || STATUS_BADGE_CLASSES.slate;

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {title}
        </span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-lg font-semibold text-white">{value}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${badgeClass}`}>
          {badgeLabel || (accent === 'emerald' ? 'Ready' : 'Pending')}
        </span>
      </div>
      <p className="mt-2 truncate text-xs text-slate-400">{detail}</p>
      {action}
    </div>
  );
}

function QuickActionCard({ icon: Icon, title, description, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 text-left transition-colors hover:border-indigo-500/40 hover:bg-slate-900"
    >
      <div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">{description}</p>
      </div>
      <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-indigo-400 group-hover:text-indigo-300">
        <span>Open tool</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
    </button>
  );
}
