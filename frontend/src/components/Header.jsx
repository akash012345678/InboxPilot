import { Menu, Activity, Mail, RefreshCw, Loader2 } from 'lucide-react';

/**
 * Top bar displaying current view title, connected Gmail pill, sync trigger, and API status.
 */
export default function Header({
  title,
  onOpenSidebar,
  healthStatus,
  gmailEmail,
  onSync,
  syncing = false,
}) {
  const statusStyles = {
    online: 'border-[#333333]/20 bg-[#F5ECDD] text-[#333333]',
    offline: 'border-[#C65D2E] bg-[#C65D2E] text-[#F5ECDD]',
    checking: 'border-[#333333]/15 bg-[#F5ECDD] text-[#333333]/75',
  };

  const statusLabels = {
    online: 'API Online',
    offline: 'API Offline',
    checking: 'Checking API...',
  };

  const state = healthStatus || 'checking';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#333333]/15 bg-[#F5ECDD]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#333333]/20 bg-[#F5ECDD] text-[#333333] transition-colors hover:border-[#C65D2E] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold tracking-tight text-[#333333] sm:text-xl">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        {gmailEmail && (
          <div className="hidden h-9 items-center gap-2 rounded-lg border border-[#333333]/20 bg-[#F5ECDD] px-3.5 text-xs font-medium text-[#333333] sm:inline-flex">
            <Mail className="h-3.5 w-3.5 text-[#C65D2E]" />
            <span className="max-w-[190px] truncate">{gmailEmail}</span>
          </div>
        )}

        {gmailEmail && onSync && (
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C65D2E] px-3.5 text-xs font-semibold text-[#F5ECDD] transition-colors hover:bg-[#C65D2E]/90 disabled:opacity-60"
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{syncing ? 'Syncing...' : 'Sync'}</span>
          </button>
        )}

        <span className="hidden h-9 items-center rounded-lg border border-[#333333]/20 bg-[#F5ECDD] px-3 text-xs font-medium text-[#333333]/80 md:inline-flex">
          Scheduler: Manual
        </span>

        <div
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${statusStyles[state]}`}
        >
          <Activity
            className={`h-3.5 w-3.5 ${
              state === 'offline' ? 'text-[#F5ECDD]' : 'text-[#C65D2E]'
            }`}
          />
          <span>{statusLabels[state]}</span>
        </div>
      </div>
    </header>
  );
}
