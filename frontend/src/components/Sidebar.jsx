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
          className="fixed inset-0 z-30 bg-[#333333]/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#333333] bg-[#333333] text-[#F5ECDD] transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#F5ECDD]/15 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#C65D2E] text-[#F5ECDD]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[#F5ECDD]">
                InboxPilot
              </span>
              <p className="text-[11px] font-medium uppercase tracking-widest text-[#F5ECDD]/70">
                AI Email Agent
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#F5ECDD]/80 transition-colors hover:bg-[#F5ECDD]/10 hover:text-[#F5ECDD] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pt-6 pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F5ECDD]/60">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1.5 px-3.5 pb-4" aria-label="Main navigation">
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
                className={`group flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'border-l-4 border-[#F5ECDD] bg-[#C65D2E] font-semibold text-[#F5ECDD]'
                    : 'text-[#F5ECDD]/85 hover:bg-[#F5ECDD]/10 hover:text-[#F5ECDD]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-[#F5ECDD]" />
                  <span>{item.label}</span>
                </span>
                {typeof count === 'number' && count > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#333333] text-[#F5ECDD]'
                        : 'bg-[#C65D2E] text-[#F5ECDD]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#F5ECDD]/15 p-4">
          <div className="rounded-lg border border-[#F5ECDD]/20 bg-[#F5ECDD]/5 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C65D2E]">
              Human-in-the-Loop
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#F5ECDD]/80">
              Understand, decide, and stage actions safely. Outgoing replies always require your confirmation.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
