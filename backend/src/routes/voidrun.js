/**
 * VoidRun game API routes
 * Mounted at /api/game/voidrun
 */
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import {
  create,
  confirmGame,
  selectTile,
  cashout,
  lose,
  abandonGame,
  reshuffle,
  getAllDeathTiles,
  getPotLimits,
  getSignerInfo,
  getTreasuryAdminCheck,
  getLeaderboard,
  getLastGame,
  getGameById,
  getGamesByPlayer,
} from '../controllers/VoidRunController.js';

const router = express.Router();

// Public endpoints (no auth required)
router.get('/signer-info', getSignerInfo);
router.get('/treasury-admin-check', getTreasuryAdminCheck);
router.get('/leaderboard', getLeaderboard);
router.get('/pot/limits', getPotLimits);

// Authenticated endpoints
router.get('/last-game', authenticateToken, getLastGame);
router.get('/game/:id', authenticateToken, getGameById);
router.get('/games', authenticateToken, getGamesByPlayer);
router.post('/create', authenticateToken, create);
router.post('/confirm', authenticateToken, confirmGame);
router.post('/selectTile', authenticateToken, selectTile);
router.post('/cashout', authenticateToken, cashout);
router.post('/lose', authenticateToken, lose);
router.post('/abandon', authenticateToken, abandonGame);
router.post('/reshuffle', authenticateToken, reshuffle);
router.post('/getAllDeathTiles', authenticateToken, getAllDeathTiles);

export { router as voidrunRoutes };
