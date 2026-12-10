import { Router } from 'express';
import {
  handleClassifyEmail,
  handleSummarizeEmail,
  handleGenerateReply,
} from '../controllers/ai.controller.js';
import {
  validateEmailPayload,
  validateReplyPayload,
} from '../middleware/validateAiRequest.js';

const router = Router();

router.post('/classify', validateEmailPayload, handleClassifyEmail);
router.post('/summarize', validateEmailPayload, handleSummarizeEmail);
router.post('/generate-reply', validateReplyPayload, handleGenerateReply);

export default router;
