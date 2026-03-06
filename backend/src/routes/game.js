import express from 'express';
import { GameController } from '../controllers/GameController.js';
import { authenticateToken } from '../middleware/auth.js';
import { validatePosition } from '../middleware/validation.js';

const router = express.Router();
const gameController = new GameController();

/**
 * @route GET /api/game/status
 * @desc Oyun durumunu getir
 */
router.get('/status', (req, res) => {
  res.json(gameController.getGameStatus());
});

/**
 * @route GET /api/game/buildings
 * @desc Bina listesini getir
 */
router.get('/buildings', (req, res) => {
  res.json(gameController.getBuildings());
});

/**
 * @route GET /api/game/player/:id
 * @desc Oyuncu bilgilerini getir (sadece sahibi görebilir)
 */
router.get('/player/:id', authenticateToken, (req, res) => {
  const wallet = req.user?.walletAddress;
  const player = gameController.getPlayer(req.params.id, wallet);
  if (player) {
    res.json(player);
  } else {
    res.status(404).json({ error: 'Player not found' });
  }
});

/**
 * @route POST /api/game/player
 * @desc Yeni oyuncu oluştur (authenticated wallet sahibi)
 */
router.post('/player', authenticateToken, (req, res) => {
  const wallet = req.user?.walletAddress;
  const player = gameController.createPlayer(req.body, wallet);
  res.status(201).json(player);
});

/**
 * @route PUT /api/game/player/:id/position
 * @desc Oyuncu pozisyonunu güncelle (sadece sahibi)
 */
router.put('/player/:id/position', authenticateToken, validatePosition, (req, res) => {
  const { x, z } = req.body;
  const wallet = req.user?.walletAddress;
  const result = gameController.updatePlayerPosition(req.params.id, x, z, wallet);
  if (result) {
    res.json(result);
  } else {
    res.status(404).json({ error: 'Player not found or not owned by this wallet' });
  }
});

export { router as gameRoutes };


