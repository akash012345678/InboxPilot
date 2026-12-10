import { Router } from 'express';
import healthRoutes from './health.routes.js';
import aiRoutes from './ai.routes.js';
import authRoutes from './auth.routes.js';
import gmailRoutes from './gmail.routes.js';

const router = Router();

router.use(healthRoutes);
router.use('/ai', aiRoutes);
router.use('/auth', authRoutes);
router.use('/gmail', gmailRoutes);

export default router;
