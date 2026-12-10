import { Router } from 'express';
import { requireGmailAuth } from '../middleware/requireGmailAuth.js';
import {
  getMessages,
  getMessageById,
  syncMessages,
  classifyMessageById,
  summarizeMessageById,
  draftReplyForMessageById,
} from '../controllers/gmail.controller.js';

const router = Router();

router.use(requireGmailAuth);

router.get('/messages', getMessages);
router.get('/messages/:id', getMessageById);
router.post('/sync', syncMessages);
router.post('/messages/:id/classify', classifyMessageById);
router.post('/messages/:id/summarize', summarizeMessageById);
router.post('/messages/:id/draft-reply', draftReplyForMessageById);

export default router;
