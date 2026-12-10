import { Menu, Activity, Mail, RefreshCw, Loader2 } from 'lucide-react';

/**
 * Top bar displaying current view title, connected Gmail pill, sync trigger, and agent status.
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
    online: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    offline: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    checking: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  };

  const statusLabels = {
    online: 'API Online',
    offline: 'API Offline',
    checking: 'Checking API...',
  };

  const state = healthStatus || 'checking';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#060a14]/90 px-4 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        {gmailEmail && (
          <div className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs text-slate-300 sm:inline-flex">
            <Mail className="h-3.5 w-3.5 text-indigo-400" />
            <span className="max-w-[180px] truncate">{gmailEmail}</span>
          </div>
        )}

        {gmailEmail && onSync && (
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 disabled:opacity-60"
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{syncing ? 'Syncing...' : 'Sync'}</span>
          </button>
        )}

        <span className="hidden rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 md:inline-flex">
          Scheduler: Manual
        </span>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${statusStyles[state]}`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>{statusLabels[state]}</span>
        </div>
      </div>
    </header>
  );
}
