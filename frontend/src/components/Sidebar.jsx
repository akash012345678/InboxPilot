import {
  LayoutDashboard,
  Inbox,
  Zap,
  CheckSquare,
  CalendarClock,
  Activity,
  Settings,
  Bot,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'my-inbox', label: 'My Inbox', icon: Inbox },
  { id: 'action-center', label: 'Action Center', icon: Zap },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare },
  { id: 'follow-ups', label: 'Follow-ups', icon: CalendarClock },
  { id: 'agent-activity', label: 'Agent Activity', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

/**
 * Responsive navigation sidebar for the InboxPilot autonomous AI email agent.
 */
export default function Sidebar({
  activeSection,
  onSelectSection,
  isOpen,
  onClose,
  badges = {},
}) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/75 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-800/80 bg-[#080d1a] transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-white">
                InboxPilot
              </span>
              <p className="text-[11px] font-medium text-slate-400">
                Autonomous AI Agent
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3 pb-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const count = badges[item.id];

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof count === 'number' && count > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isActive
                        ? 'bg-indigo-500/25 text-indigo-200'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              Agent Loop
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Understand · Decide · Act with human approval for all outgoing replies.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
