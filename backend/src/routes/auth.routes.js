import { Router } from 'express';
import {
  startGoogleAuth,
  googleAuthCallback,
  getAuthStatus,
  disconnectAuth,
} from '../controllers/auth.controller.js';

const router = Router();

router.get('/google', startGoogleAuth);
router.get('/google/callback', googleAuthCallback);
router.get('/status', getAuthStatus);
router.post('/disconnect', disconnectAuth);

export default router;
