import { Router } from 'express';
import { requireGmailAuth } from '../middleware/requireGmailAuth.js';
import {
  getMessages,
  getMessageById,
  syncMessages,
  classifyMessageById,
  summarizeMessageById,
  draftReplyForMessageById,
  getOverview,
  getDrafts,
  patchDraft,
  postSendDraft,
  getFollowups,
  getActionCenter,
  getActivity,
  reprocessPending,
  decideMessageById,
  executeMessageById,
  getDecisions,
  getActions,
  approveAction,
  rejectAction,
  getAgentMemory,
} from '../controllers/gmail.controller.js';

const router = Router();

router.use(requireGmailAuth);

router.get('/overview', getOverview);
router.get('/drafts', getDrafts);
router.patch('/drafts/:draftId', patchDraft);
router.post('/drafts/:draftId/send', postSendDraft);
router.get('/followups', getFollowups);
router.get('/action-center', getActionCenter);
router.get('/activity', getActivity);
router.get('/messages', getMessages);
router.get('/messages/:id', getMessageById);
router.post('/sync', syncMessages);
router.post('/reprocess-pending', reprocessPending);
router.post('/messages/:id/decide', decideMessageById);
router.post('/messages/:id/execute', executeMessageById);
router.get('/decisions', getDecisions);
router.get('/actions', getActions);
router.patch('/actions/:actionId/approve', approveAction);
router.patch('/actions/:actionId/reject', rejectAction);
router.get('/agent-memory', getAgentMemory);
router.post('/messages/:id/classify', classifyMessageById);
router.post('/messages/:id/summarize', summarizeMessageById);
router.post('/messages/:id/draft-reply', draftReplyForMessageById);

export default router;
