import express from 'express';
import { create, resolve } from '../controllers/CoinflipController.js';

const router = express.Router();

router.post('/create', create);
router.post('/resolve', resolve);
router.get('/results/:address', (req, res) => {
  // lazy import to avoid circulars
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getResultsByPlayer(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for results route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

router.get('/games', (req, res) => {
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getGamesByPlayer(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for games route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

router.get('/game/:id', (req, res) => {
  import('../controllers/CoinflipController.js').then(mod => {
    return mod.getGameById(req, res);
  }).catch((e) => {
    console.error('Failed to load coinflip controller for game route', e);
    res.status(500).json({ error: 'Internal server error' });
  });
});

export { router as coinflipRoutes };

