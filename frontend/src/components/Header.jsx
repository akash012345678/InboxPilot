import { Menu, Activity } from 'lucide-react';

/**
 * Top bar displaying current view title, mobile menu trigger, and live backend health status.
 */
export default function Header({ title, onOpenSidebar, healthStatus }) {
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
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-800/80 bg-slate-950/80 px-4 backdrop-blur-md sm:px-6">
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

      <div
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${statusStyles[state]}`}
      >
        <Activity className="h-3.5 w-3.5" />
        <span>{statusLabels[state]}</span>
      </div>
    </header>
  );
}
