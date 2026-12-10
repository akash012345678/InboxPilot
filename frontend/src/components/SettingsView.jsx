import { useState } from 'react';
import { Mail, LogOut, Loader2, ShieldCheck, Sparkles, Database, AlertCircle } from 'lucide-react';
import { disconnectGmailApi, getGoogleAuthStartUrl } from '../api/aiClient';
import EmailWorkspace from './EmailWorkspace';

/**
 * Settings view preserving Gmail OAuth management, environment readiness, and AI playground.
 */
export default function SettingsView({
  authStatus,
  healthData,
  onRefreshStatus,
  emailSubject,
  emailBody,
  onSubjectChange,
  onBodyChange,
}) {
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState('');
  const [testMode, setTestMode] = useState('classify');

  const isConnected = Boolean(authStatus?.connected);
  const account = authStatus?.account;

  async function handleDisconnect() {
    setDisconnecting(true);
    setError('');
    try {
      await disconnectGmailApi();
      await onRefreshStatus?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Gmail account');
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-6">
        <h2 className="text-base font-semibold text-white">Gmail OAuth 2.0 Connection</h2>
        <p className="mt-1 text-sm text-slate-400">
          Tokens are encrypted with AES-256-GCM in MongoDB and never exposed to the browser.
        </p>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white">
              {isConnected ? account?.emailAddress : 'No Gmail account connected'}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {isConnected
                ? `Connected: ${new Date(account.connectedAt).toLocaleString()} · Read-only scope`
                : 'Use your separate testing Gmail account when authorizing.'}
            </p>
          </div>

          {!isConnected ? (
            <a
              href={getGoogleAuthStartUrl()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <Mail className="h-4 w-4" />
              Connect Gmail
            </a>
          ) : (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={disconnecting}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
            >
              {disconnecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Disconnect Gmail
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Backend API
          </div>
          <p className="mt-2 text-sm font-semibold text-white">
            {healthData?.service || 'inboxpilot-backend'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            Gemini Model
          </div>
          <p className="mt-2 text-sm font-semibold text-white">
            {healthData?.aiModel || 'gemini-3.5-flash-lite'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <Database className="h-4 w-4 text-emerald-400" />
            MongoDB Atlas
          </div>
          <p className="mt-2 text-sm font-semibold text-white">
            {healthData?.dbConnected ? 'Connected' : 'Disconnected'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Gemini AI Sandbox</h3>
            <p className="text-xs text-slate-400">
              Test classification, summarization, or reply drafting on custom email text.
            </p>
          </div>
          <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            {[
              { id: 'classify', label: 'Classify' },
              { id: 'summarize', label: 'Summarize' },
              { id: 'reply', label: 'Draft Reply' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setTestMode(m.id)}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  testMode === m.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <EmailWorkspace
          mode={testMode}
          subject={emailSubject}
          body={emailBody}
          onSubjectChange={onSubjectChange}
          onBodyChange={onBodyChange}
        />
      </div>
    </div>
  );
}
