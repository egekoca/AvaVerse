import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { create, resolve, getPotLimits, getLeaderboard } from '../controllers/CoinflipController.js';

const router = express.Router();

router.get('/pot-limits', getPotLimits);
router.get('/leaderboard', getLeaderboard);
router.post('/create', authenticateToken, create);
router.post('/resolve', authenticateToken, resolve);
router.get('/results/me', authenticateToken, (req, res) => {
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getResultsByPlayer(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for results route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

router.get('/games', authenticateToken, (req, res) => {
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getGamesByPlayer(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for games route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

router.get('/game/:id', authenticateToken, (req, res) => {
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getGameById(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for game route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

export { router as coinflipRoutes };

