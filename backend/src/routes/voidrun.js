/**
 * VoidRun game API routes
 * Mounted at /api/game/voidrun
 */
import express from 'express';
import {
  create,
  preview,
  selectTile,
  cashout,
  lose,
  abandonGame,
  shuffle,
  reshuffle,
  getAllDeathTiles,
  getPotLimits,
  getSignerInfo,
  getLeaderboard,
  getLastGame,
  getGameById,
  getGamesByPlayer,
} from '../controllers/VoidRunController.js';

const router = express.Router();

router.get('/signer-info', getSignerInfo);
router.get('/leaderboard', getLeaderboard);
router.get('/last-game', getLastGame);
router.get('/game/:id', getGameById);
router.get('/games', getGamesByPlayer);
router.post('/preview', preview);
router.post('/create', create);
router.post('/selectTile', selectTile);
router.post('/cashout', cashout);
router.post('/lose', lose);
router.post('/abandon', abandonGame);
router.post('/shuffle', shuffle);
router.post('/reshuffle', reshuffle);
router.post('/getAllDeathTiles', getAllDeathTiles);
router.get('/pot/limits', getPotLimits);

export { router as voidrunRoutes };
