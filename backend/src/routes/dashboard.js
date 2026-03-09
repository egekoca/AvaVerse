/**
 * Dashboard routes
 * Stats for allowed wallets only. Mounted at /api/dashboard
 */
import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { getStats, getOnchainStats } from '../controllers/DashboardController.js';

const router = Router();

router.get('/stats', authenticateToken, getStats);
router.get('/onchain', authenticateToken, getOnchainStats);

export { router as dashboardRoutes };
