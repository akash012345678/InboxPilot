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
} from 'lucide-react';

const SECTION_DETAILS = {
  overview: {
    heading: 'Autonomous Email Control Center',
    description:
      'Monitor system readiness, connected services, and upcoming AI triage workflows for InboxPilot.',
    icon: ShieldCheck,
    emptyTitle: 'Ready for Integration Setup',
    emptyDescription:
      'Connect MongoDB, Gmail OAuth 2.0, and the Gemini API in your environment configuration to begin autonomous email processing.',
  },
  'smart-inbox': {
    heading: 'Smart Inbox',
    description:
      'Prioritized email stream ranked by urgency, sender context, and actionability.',
    icon: Inbox,
    emptyTitle: 'No Gmail Account Connected',
    emptyDescription:
      'Authenticate with Gmail OAuth 2.0 to fetch and triage your incoming messages.',
  },
  categories: {
    heading: 'Categories',
    description:
      'Automated classification rules and AI-assigned labels for incoming mail.',
    icon: Tags,
    emptyTitle: 'No Categories Synced',
    emptyDescription:
      'Email classification requires an active Gemini API key and Gmail label permissions.',
  },
  'ai-summaries': {
    heading: 'AI Summaries',
    description:
      'Concise thread digests, key decisions, and extracted action items.',
    icon: Sparkles,
    emptyTitle: 'No Thread Summaries Yet',
    emptyDescription:
      'Once emails are synced, Gemini will generate structured summaries here.',
  },
  'smart-replies': {
    heading: 'Smart Replies',
    description:
      'Context-aware draft responses awaiting review or autonomous dispatch.',
    icon: Reply,
    emptyTitle: 'No Draft Replies Queued',
    emptyDescription:
      'Configure your tone preferences and Gmail send permissions to generate reply drafts.',
  },
  'automation-history': {
    heading: 'Automation History',
    description:
      'Audit log of every autonomous action, label applied, and draft created.',
    icon: History,
    emptyTitle: 'No Automation Runs Recorded',
    emptyDescription:
      'Autonomous triage and labeling events will appear here once the agent is active.',
  },
  settings: {
    heading: 'Settings',
    description:
      'Manage OAuth 2.0 credentials, Gemini model configuration, and automation guardrails.',
    icon: Settings,
    emptyTitle: 'Environment Configuration Required',
    emptyDescription:
      'Set MONGODB_URI, GEMINI_API_KEY, and Google OAuth 2.0 variables in backend/.env.',
  },
};

/**
 * Render the active dashboard section with honest integration status cards.
 */
export default function DashboardView({ activeSection, healthData, healthStatus }) {
  const section = SECTION_DETAILS[activeSection] || SECTION_DETAILS.overview;
  const SectionIcon = section.icon;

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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatusCard
            title="Backend API"
            value={healthStatus === 'online' ? 'Healthy' : healthStatus === 'checking' ? 'Checking' : 'Unreachable'}
            detail={healthData?.service ? `${healthData.service} · uptime ${healthData.uptimeSeconds}s` : 'GET /api/health'}
            icon={ShieldCheck}
            accent={healthStatus === 'online' ? 'emerald' : 'slate'}
          />
          <StatusCard
            title="Gmail OAuth 2.0"
            value="Not Connected"
            detail="Awaiting OAuth client setup"
            icon={Mail}
            accent="slate"
          />
          <StatusCard
            title="Gemini AI Engine"
            value="Not Configured"
            detail="Awaiting GEMINI_API_KEY"
            icon={Sparkles}
            accent="slate"
          />
          <StatusCard
            title="MongoDB Store"
            value="Not Connected"
            detail="Awaiting MONGODB_URI"
            icon={Database}
            accent="slate"
          />
        </div>
      )}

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
    </div>
  );
}

function StatusCard({ title, value, detail, icon: Icon, accent }) {
  const badgeClass =
    accent === 'emerald'
      ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
      : 'bg-slate-800 text-slate-300 ring-slate-700';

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
          {accent === 'emerald' ? 'Live' : 'Pending'}
        </span>
      </div>
      <p className="mt-2 truncate text-xs text-slate-400">{detail}</p>
    </div>
  );
}
