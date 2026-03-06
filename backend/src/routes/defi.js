import express from 'express';
import { DefiController } from '../controllers/DefiController.js';
import { authenticateToken } from '../middleware/auth.js';
import { defiWriteLimiter } from '../middleware/rateLimiter.js';
import {
  validateSwapQuoteQuery,
  validateSwapExecuteBody,
  validateLendingDepositBody,
  validateNftMintBody,
  validateFaucetPlayer,
  validateFaucetClaimBody,
} from '../middleware/validation.js';

const router = express.Router();
const defiController = new DefiController();

/**
 * @route GET /api/defi/swap/quote
 * @desc Swap fiyat teklifi al
 */
router.get('/swap/quote', validateSwapQuoteQuery, (req, res) => {
  const { from, to, amount } = req.query;
  const quote = defiController.getSwapQuote(from, to, parseFloat(amount));
  res.json(quote);
});

/**
 * @route POST /api/defi/swap/execute
 * @desc Swap işlemi gerçekleştir
 */
router.post('/swap/execute', defiWriteLimiter, authenticateToken, validateSwapExecuteBody, (req, res) => {
  const { from, to, amount, playerId } = req.body;
  const tokenPlayerId = req.user?.userId;
  if (playerId && tokenPlayerId && playerId !== tokenPlayerId) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerId does not match authenticated user' });
  }

  const result = defiController.executeSwap(from, to, amount, tokenPlayerId || playerId);
  res.json(result);
});

/**
 * @route GET /api/defi/lending/pools
 * @desc Lending havuzlarını listele
 */
router.get('/lending/pools', (req, res) => {
  res.json(defiController.getLendingPools());
});

/**
 * @route POST /api/defi/lending/deposit
 * @desc Lending havuzuna yatırım yap
 */
router.post('/lending/deposit', defiWriteLimiter, authenticateToken, validateLendingDepositBody, (req, res) => {
  const { poolId, amount, playerId } = req.body;
  const tokenPlayerId = req.user?.userId;
  if (playerId && tokenPlayerId && playerId !== tokenPlayerId) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerId does not match authenticated user' });
  }

  const result = defiController.deposit(poolId, amount, tokenPlayerId || playerId);
  res.json(result);
});

/**
 * @route GET /api/defi/nft/collections
 * @desc NFT koleksiyonlarını listele
 */
router.get('/nft/collections', (req, res) => {
  res.json(defiController.getNFTCollections());
});

/**
 * @route POST /api/defi/nft/mint
 * @desc Yeni NFT oluştur
 */
router.post('/nft/mint', defiWriteLimiter, authenticateToken, validateNftMintBody, (req, res) => {
  const { collectionId, playerId } = req.body;
  const tokenPlayerId = req.user?.userId;
  if (playerId && tokenPlayerId && playerId !== tokenPlayerId) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerId does not match authenticated user' });
  }

  const result = defiController.mintNFT(collectionId, tokenPlayerId || playerId);
  res.json(result);
});

/**
 * @route GET /api/defi/faucet/status
 * @desc Faucet durumunu kontrol et
 */
router.get('/faucet/status', authenticateToken, validateFaucetPlayer, (req, res) => {
  const { playerId } = req.query;
  const tokenPlayerId = req.user?.userId;
  if (playerId && tokenPlayerId && playerId !== tokenPlayerId) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerId does not match authenticated user' });
  }

  res.json(defiController.getFaucetStatus(tokenPlayerId || playerId));
});

/**
 * @route POST /api/defi/faucet/claim
 * @desc Günlük ödül talep et
 */
router.post('/faucet/claim', defiWriteLimiter, authenticateToken, validateFaucetClaimBody, (req, res) => {
  const { playerId } = req.body;
  const tokenPlayerId = req.user?.userId;
  if (playerId && tokenPlayerId && playerId !== tokenPlayerId) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerId does not match authenticated user' });
  }

  const result = defiController.claimFaucet(tokenPlayerId || playerId);
  res.json(result);
});

export { router as defiRoutes };


