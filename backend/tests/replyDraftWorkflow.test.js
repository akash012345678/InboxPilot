import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import Email from '../src/models/Email.js';
import EmailSummary from '../src/models/EmailSummary.js';
import EmailDecision from '../src/models/EmailDecision.js';
import AgentAction from '../src/models/AgentAction.js';
import ReplyDraft from '../src/models/ReplyDraft.js';
import AutomationLog from '../src/models/AutomationLog.js';
import {
  createEmailReplyDraft,
  sendReplyDraft,
  listActionCenterItems,
} from '../src/services/gmail.service.js';
import { sanitizeReplyPlaceholders } from '../src/services/gemini.service.js';

/**
 * Helper to create a chainable Mongoose-like query stub.
 */
function makeQuery(result) {
  const q = {
    sort() {
      return q;
    },
    limit() {
      return q;
    },
    select() {
      return q;
    },
    populate() {
      return q;
    },
    lean: async () => result,
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return q;
}

test('Strict reply-draft workflow (scenarios A through H)', async (t) => {
  const store = {
    emails: new Map(),
    drafts: new Map(),
    actions: new Map(),
  };

  const noReplyEmailId = new mongoose.Types.ObjectId();
  const replyEmailId = new mongoose.Types.ObjectId();
  const accountId = new mongoose.Types.ObjectId();

  store.emails.set(String(noReplyEmailId), {
    _id: noReplyEmailId,
    gmailMessageId: 'msg-no-reply',
    threadId: 'thread-no-reply',
    from: 'Recruiter <hr@company.com>',
    to: ['akash.test@gmail.com'],
    subject: 'Final Interview Schedule - Tomorrow at 10 AM',
    body: 'No reply or confirmation is required from your side.',
    receivedAt: new Date('2026-12-10T10:00:00Z'),
    category: 'Job',
    priority: 'High',
    requiresReply: false,
    replySent: false,
    classificationReason: 'Interview scheduled; no reply needed.',
  });

  store.emails.set(String(replyEmailId), {
    _id: replyEmailId,
    gmailMessageId: 'msg-reply-needed',
    threadId: 'thread-reply-needed',
    from: 'Hiring Manager <manager@acme.com>',
    replyTo: 'interviews@acme.com',
    to: ['akash.test@gmail.com'],
    subject: 'Urgent - Job Interview Confirmation Required',
    body: 'Please reply to confirm your availability for tomorrow at 2 PM.',
    receivedAt: new Date('2026-12-10T11:00:00Z'),
    category: 'Job',
    priority: 'High',
    requiresReply: true,
    replySent: false,
    classificationReason: 'Explicit confirmation requested.',
  });

  // Stub Mongoose model methods cleanly inside test scope
  const originals = {
    EmailFind: Email.find,
    EmailFindOne: Email.findOne,
    EmailFindById: Email.findById,
    EmailFindByIdAndUpdate: Email.findByIdAndUpdate,
    SummaryFind: EmailSummary.find,
    DecisionFind: EmailDecision.find,
    ActionFind: AgentAction.find,
    ActionUpdateMany: AgentAction.updateMany,
    DraftFind: ReplyDraft.find,
    DraftFindOne: ReplyDraft.findOne,
    DraftFindById: ReplyDraft.findById,
    DraftCreate: ReplyDraft.create,
    DraftFindOneAndUpdate: ReplyDraft.findOneAndUpdate,
    DraftUpdateMany: ReplyDraft.updateMany,
    LogFindOne: AutomationLog.findOne,
    LogCreate: AutomationLog.create,
  };

  t.after(() => {
    Email.find = originals.EmailFind;
    Email.findOne = originals.EmailFindOne;
    Email.findById = originals.EmailFindById;
    Email.findByIdAndUpdate = originals.EmailFindByIdAndUpdate;
    EmailSummary.find = originals.SummaryFind;
    EmailDecision.find = originals.DecisionFind;
    AgentAction.find = originals.ActionFind;
    AgentAction.updateMany = originals.ActionUpdateMany;
    ReplyDraft.find = originals.DraftFind;
    ReplyDraft.findOne = originals.DraftFindOne;
    ReplyDraft.findById = originals.DraftFindById;
    ReplyDraft.create = originals.DraftCreate;
    ReplyDraft.findOneAndUpdate = originals.DraftFindOneAndUpdate;
    ReplyDraft.updateMany = originals.DraftUpdateMany;
    AutomationLog.findOne = originals.LogFindOne;
    AutomationLog.create = originals.LogCreate;
  });

  Email.find = () => makeQuery(Array.from(store.emails.values()));
  Email.findOne = (q) => makeQuery(store.emails.get(String(q._id)) || null);
  Email.findById = (id) => makeQuery(store.emails.get(String(id)) || null);
  Email.findByIdAndUpdate = async (id, update) => {
    const doc = store.emails.get(String(id));
    if (!doc) return null;
    Object.assign(doc, update.$set || {});
    return doc;
  };

  EmailSummary.find = () => makeQuery([]);
  EmailDecision.find = () => makeQuery([]);
  AgentAction.find = () => makeQuery([]);
  AgentAction.updateMany = async () => ({ modifiedCount: 1 });
  AutomationLog.findOne = () => makeQuery(null);
  AutomationLog.create = async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc });

  ReplyDraft.find = (q = {}) => {
    const statuses = q.status?.$in || (q.status ? [q.status] : null);
    const matches = Array.from(store.drafts.values()).filter((d) => {
      if (statuses && !statuses.includes(d.status)) return false;
      return true;
    });
    return makeQuery(matches);
  };

  ReplyDraft.findOne = (q = {}) => {
    const statuses = q.status?.$in || (q.status ? [q.status] : null);
    const match = Array.from(store.drafts.values()).find((d) => {
      if (q.emailId && String(d.emailId) !== String(q.emailId)) return false;
      if (statuses && !statuses.includes(d.status)) return false;
      return true;
    });
    return makeQuery(match || null);
  };

  ReplyDraft.findById = (id) => {
    const d = store.drafts.get(String(id));
    if (!d) return makeQuery(null);
    const doc = {
      ...d,
      async save() {
        store.drafts.set(String(d._id), this);
        return this;
      },
      toObject() {
        return { ...this };
      },
    };
    return makeQuery(doc);
  };

  ReplyDraft.create = async (payload) => {
    const id = new mongoose.Types.ObjectId();
    const record = {
      _id: id,
      ...payload,
      createdAt: new Date(),
      toObject() {
        return { ...record };
      },
    };
    store.drafts.set(String(id), record);
    return record;
  };

  ReplyDraft.findOneAndUpdate = async (filter, update) => {
    const d = store.drafts.get(String(filter._id));
    if (!d || d.status !== filter.status || d.sendInProgress === true) return null;
    Object.assign(d, update.$set || {});
    return {
      ...d,
      async save() {
        const clean = { ...this };
        delete clean.save;
        store.drafts.set(String(d._id), clean);
        return this;
      },
    };
  };
  ReplyDraft.updateMany = async () => ({ modifiedCount: 0 });

  const connectedAccount = {
    _id: accountId,
    emailAddress: 'akash.test@gmail.com',
    displayName: 'Akash',
  };

  let generatorCalls = 0;
  const mockGenerator = async ({ subject }) => {
    generatorCalls += 1;
    return {
      subject: `Re: ${subject}`,
      tone: 'Professional',
      draft: 'Thank you for reaching out. I confirm my availability.\n\nBest regards,\nAkash',
    };
  };

  // A. requiresReply false -> backend rejects draft creation & Action Center shows requiresReply: false
  await assert.rejects(
    () => createEmailReplyDraft(String(noReplyEmailId), 'Professional', connectedAccount, mockGenerator),
    /does not require a reply/i
  );
  assert.equal(generatorCalls, 0);

  let ac = await listActionCenterItems();
  const noReplyItem = ac.items.find((i) => String(i._id) === String(noReplyEmailId));
  assert.equal(noReplyItem.requiresReply, false);
  assert.equal(noReplyItem.hasPendingDraft, false);
  assert.equal(noReplyItem.hasSentReply, false);

  // B. requiresReply true -> Action Center shows requiresReply: true, no draft yet
  const replyItemBefore = ac.items.find((i) => String(i._id) === String(replyEmailId));
  assert.equal(replyItemBefore.requiresReply, true);
  assert.equal(replyItemBefore.hasPendingDraft, false);
  assert.equal(replyItemBefore.hasSentReply, false);
  assert.equal(replyItemBefore.replyStatus, 'none');

  // C. Click Prepare Reply Draft -> one draft generated and associated with connected account
  const created = await createEmailReplyDraft(
    String(replyEmailId),
    'Professional',
    connectedAccount,
    mockGenerator
  );
  assert.equal(created.reusedExisting, false);
  assert.equal(created.draft.status, 'pending_approval');
  assert.equal(created.draft.connectedAccountEmail, 'akash.test@gmail.com');
  assert.equal(created.draft.recipient, 'interviews@acme.com');
  assert.equal(generatorCalls, 1);

  ac = await listActionCenterItems();
  const replyItemPending = ac.items.find((i) => String(i._id) === String(replyEmailId));
  assert.equal(replyItemPending.hasPendingDraft, true);
  assert.equal(replyItemPending.replyStatus, 'pending_approval');

  // D. Click again -> existing draft is reused, Gemini is NOT called again
  const reused = await createEmailReplyDraft(
    String(replyEmailId),
    'Professional',
    connectedAccount,
    mockGenerator
  );
  assert.equal(reused.reusedExisting, true);
  assert.equal(String(reused.draft._id), String(created.draft._id));
  assert.equal(generatorCalls, 1);

  // H. Gmail sending failure -> draft remains retryable ('approved'), NOT marked 'sent'
  await assert.rejects(
    () =>
      sendReplyDraft(
        String(created.draft._id),
        { approveIfPending: true, confirmSend: true },
        connectedAccount,
        async () => {
          throw new Error('Gmail 503 Service Unavailable');
        }
      ),
    /Gmail 503 Service Unavailable/
  );
  const afterFailure = store.drafts.get(String(created.draft._id));
  assert.equal(afterFailure.status, 'approved');
  assert.equal(afterFailure.sendInProgress, false);
  assert.match(afterFailure.sendError, /503/);
  assert.equal(store.emails.get(String(replyEmailId)).replySent, false);

  // E. Approve & Send retry -> succeeds, uses Reply-To recipient, saves sentAt & sentMessageId
  let capturedRaw = '';
  let capturedThreadId = '';
  const sentRes = await sendReplyDraft(
    String(created.draft._id),
    { approveIfPending: false, confirmSend: true },
    connectedAccount,
    async ({ raw, threadId }) => {
      capturedRaw = Buffer.from(raw, 'base64url').toString('utf8');
      capturedThreadId = threadId;
      return { data: { id: 'gmail-msg-999', threadId } };
    }
  );
  assert.match(capturedRaw, /To: interviews@acme\.com/);
  assert.equal(capturedThreadId, 'thread-reply-needed');
  assert.equal(sentRes.draft.status, 'sent');
  assert.equal(sentRes.draft.sentMessageId, 'gmail-msg-999');
  assert.ok(sentRes.draft.sentAt);
  assert.equal(store.emails.get(String(replyEmailId)).replySent, true);

  // F & G. After sending (and across refreshes/syncs) -> Action Center shows Reply Sent, blocks new draft
  ac = await listActionCenterItems();
  const replyItemSent = ac.items.find((i) => String(i._id) === String(replyEmailId));
  assert.equal(replyItemSent.hasSentReply, true);
  assert.equal(replyItemSent.hasPendingDraft, false);
  assert.equal(replyItemSent.replyStatus, 'sent');

  await assert.rejects(
    () => createEmailReplyDraft(String(replyEmailId), 'Professional', connectedAccount, mockGenerator),
    /already been sent/i
  );
  assert.equal(generatorCalls, 1);
});

test('sanitizeReplyPlaceholders replaces placeholders with connected displayName and never invents one', () => {
  assert.equal(
    sanitizeReplyPlaceholders('Hi Sarah,\n\nConfirmed.\n\nBest regards,\n[Your Name]', 'Akash K'),
    'Hi Sarah,\n\nConfirmed.\n\nBest regards,\nAkash K'
  );
  assert.equal(
    sanitizeReplyPlaceholders('Hi Sarah,\n\nConfirmed.\n\nBest regards,\n{{Insert Your Name}}', 'Akash K'),
    'Hi Sarah,\n\nConfirmed.\n\nBest regards,\nAkash K'
  );
  assert.equal(
    sanitizeReplyPlaceholders('Hi Sarah,\n\nConfirmed.\n\nBest regards,', 'Akash K'),
    'Hi Sarah,\n\nConfirmed.\n\nBest regards,\nAkash K'
  );
  assert.equal(
    sanitizeReplyPlaceholders('Hi Sarah,\n\nConfirmed.\n\nBest regards,\n[Your Name]', ''),
    'Hi Sarah,\n\nConfirmed.\n\nBest regards,'
  );
});
