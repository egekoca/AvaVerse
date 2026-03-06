import express from 'express';
import multer from 'multer';
import { NFTDeployController } from '../controllers/NFTDeployController.js';
import { authenticateToken } from '../middleware/auth.js';
import { nftDeployLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Multer config: memory storage, 10MB limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

/**
 * @route POST /api/nft-deploy/upload-image
 * @desc Upload NFT image to Pinata IPFS
 * @body multipart/form-data with 'file' field
 */
router.post(
  '/upload-image',
  nftDeployLimiter,
  authenticateToken,
  upload.single('file'),
  NFTDeployController.uploadImage
);

/**
 * @route POST /api/nft-deploy/upload-metadata
 * @desc Upload NFT metadata JSON to Pinata IPFS
 * @body { name, description, image }
 */
router.post(
  '/upload-metadata',
  nftDeployLimiter,
  authenticateToken,
  NFTDeployController.uploadMetadata
);

export { router as nftDeployRoutes };
