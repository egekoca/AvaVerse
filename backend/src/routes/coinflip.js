import express from 'express';
import { create, resolve } from '../controllers/CoinflipController.js';

const router = express.Router();

router.post('/create', create);
router.post('/resolve', resolve);

export { router as coinflipRoutes };

