import { useState } from 'react';
import {
  Loader2,
  AlertCircle,
  Copy,
  Check,
  Tags,
  Sparkles,
  Reply,
  ShieldAlert,
} from 'lucide-react';
import {
  classifyEmailApi,
  summarizeEmailApi,
  generateReplyApi,
} from '../api/aiClient';

const TONES = ['Professional', 'Friendly', 'Formal', 'Concise'];

const PRIORITY_STYLES = {
  High: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  Medium: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  Low: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
};

/**
 * Interactive AI email workbench supporting classification, summarization, and smart reply drafts.
 */
export default function EmailWorkspace({ mode, subject, body, onSubjectChange, onBodyChange }) {
  const [tone, setTone] = useState('Professional');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [classifyResult, setClassifyResult] = useState(null);
  const [summaryResult, setSummaryResult] = useState(null);
  const [replyResult, setReplyResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const modeConfig = {
    classify: {
      buttonLabel: 'Classify Email',
      loadingLabel: 'Classifying...',
      icon: Tags,
    },
    summarize: {
      buttonLabel: 'Summarize Email',
      loadingLabel: 'Summarizing...',
      icon: Sparkles,
    },
    reply: {
      buttonLabel: 'Generate Draft Reply',
      loadingLabel: 'Generating Draft...',
      icon: Reply,
    },
  }[mode];

  const ActionIcon = modeConfig.icon;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setCopied(false);

    if (!subject.trim() || !body.trim()) {
      setError('Please enter both an email subject and body.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'classify') {
        const data = await classifyEmailApi({ subject, body });
        setClassifyResult(data);
      } else if (mode === 'summarize') {
        const data = await summarizeEmailApi({ subject, body });
        setSummaryResult(data);
      } else if (mode === 'reply') {
        const data = await generateReplyApi({ subject, body, tone });
        setReplyResult(data);
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyReply() {
    if (!replyResult?.draft) return;
    try {
      await navigator.clipboard.writeText(replyResult.draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy to clipboard. Please copy the draft manually.');
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6 lg:col-span-6"
      >
        <div>
          <label
            htmlFor="email-subject"
            className="block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            Email Subject
          </label>
          <input
            id="email-subject"
            type="text"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            placeholder="e.g. Interview Invitation — Senior Frontend Engineer"
            maxLength={300}
            className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label
            htmlFor="email-body"
            className="block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            Email Body
          </label>
          <textarea
            id="email-body"
            rows={8}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            placeholder="Paste the email content here..."
            maxLength={20000}
            className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {mode === 'reply' && (
          <div>
            <label
              htmlFor="reply-tone"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Reply Tone
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TONES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTone(option)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    tone === option
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{modeConfig.loadingLabel}</span>
            </>
          ) : (
            <>
              <ActionIcon className="h-4 w-4" />
              <span>{modeConfig.buttonLabel}</span>
            </>
          )}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6 lg:col-span-6">
        {mode === 'classify' && <ClassificationResultPanel result={classifyResult} />}
        {mode === 'summarize' && <SummaryResultPanel result={summaryResult} />}
        {mode === 'reply' && (
          <ReplyResultPanel
            result={replyResult}
            copied={copied}
            onCopy={handleCopyReply}
          />
        )}
      </div>
    </div>
  );
}

function ClassificationResultPanel({ result }) {
  if (!result) {
    return (
      <EmptyResult
        icon={Tags}
        title="Classification Output"
        description="Submit an email subject and body to inspect its category, priority, reply requirement, sentiment, and reasoning."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
        <h3 className="text-sm font-semibold text-white">Classification Result</h3>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            PRIORITY_STYLES[result.priority] || 'border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {result.priority} Priority
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricBox label="Category" value={result.category} />
        <MetricBox label="Sentiment" value={result.sentiment} />
        <MetricBox
          label="Requires Reply"
          value={result.requiresReply ? 'Yes' : 'No'}
        />
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Reasoning
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{result.reason}</p>
      </div>
    </div>
  );
}

function SummaryResultPanel({ result }) {
  if (!result) {
    return (
      <EmptyResult
        icon={Sparkles}
        title="AI Summary Output"
        description="Submit an email to extract a short summary, important points, dates/deadlines, and required actions."
      />
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="border-b border-slate-800 pb-3 text-sm font-semibold text-white">
        Structured Summary
      </h3>

      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Short Summary
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{result.summary}</p>
      </div>

      <BulletSection title="Important Points" items={result.importantPoints} />
      <BulletSection title="Dates & Deadlines" items={result.datesAndDeadlines} />
      <BulletSection title="Required Actions" items={result.requiredActions} />
    </div>
  );
}

function ReplyResultPanel({ result, copied, onCopy }) {
  if (!result) {
    return (
      <EmptyResult
        icon={Reply}
        title="Smart Reply Draft"
        description="Choose a tone and generate a contextual reply draft. Drafts are never sent automatically."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Generated Draft</h3>
          <p className="text-xs text-slate-400">Tone: {result.tone}</p>
        </div>

        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Reply</span>
            </>
          )}
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
        <span>Draft only — InboxPilot never sends emails automatically.</span>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <p className="text-xs font-medium text-slate-400">Subject: {result.subject}</p>
        <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-200">
          {result.draft}
        </pre>
      </div>
    </div>
  );
}

function MetricBox({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

function BulletSection({ title, items }) {
  const list = Array.isArray(items) ? items : [];
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
        {title}
      </p>
      {list.length === 0 ? (
        <p className="mt-1.5 text-xs text-slate-500">None identified.</p>
      ) : (
        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-slate-200">
          {list.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyResult({ icon: Icon, title, description }) {
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-300">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
      <p className="mt-2 max-w-sm text-sm text-slate-400">{description}</p>
    </div>
  );
}
