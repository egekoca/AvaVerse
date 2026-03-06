/**
 * Input Validation Middleware
 * Validation rules for API endpoints using express-validator
 */
import { body, param, query, validationResult } from 'express-validator';

/**
 * Validation error handler middleware
 */
export const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Invalid input data',
      errors: errors.array()
    });
  }
  next();
};

/**
 * Wallet address validation
 * Ethereum address format: 0x followed by 40 hex characters
 */
const walletAddressRegex = /^0x[a-fA-F0-9]{40}$/;

/**
 * Domain name validation
 * Alphanumeric and hyphens, 3-63 characters
 */
const domainNameRegex = /^[a-zA-Z0-9-]{3,63}$/;

// Wallet address param validation
export const validateWalletAddress = [
  param('address')
    .matches(walletAddressRegex)
    .withMessage('Invalid wallet address format'),
  handleValidationErrors
];

// XP amount validation
export const validateXPAmount = [
  body('amount')
    .isInt({ min: 0, max: 10000 })
    .withMessage('XP amount must be an integer between 0 and 10000'),
  handleValidationErrors
];

// Position validation
export const validatePosition = [
  body('x')
    .isFloat()
    .withMessage('X coordinate must be a number'),
  body('z')
    .isFloat()
    .withMessage('Z coordinate must be a number'),
  body('y')
    .optional()
    .isFloat()
    .withMessage('Y coordinate must be a number'),
  handleValidationErrors
];

// Stats validation
export const validateStats = [
  body('stat')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Stat key is required'),
  body('increment')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Increment must be a positive integer'),
  handleValidationErrors
];

// NFT validation
export const validateNFT = [
  body('tokenId')
    .optional()
    .isString()
    .withMessage('Token ID must be a string'),
  body('contractAddress')
    .optional()
    .matches(walletAddressRegex)
    .withMessage('Contract address must be a valid Ethereum address'),
  handleValidationErrors
];

// Leaderboard limit and offset validation
export const validateLeaderboardLimit = [
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be an integer between 1 and 100'),
  query('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Offset must be a non-negative integer'),
  handleValidationErrors
];

// Domain name validation
export const validateDomainName = [
  body('domain')
    .optional()
    .isString()
    .trim()
    .matches(domainNameRegex)
    .withMessage('Domain name must be 3-63 alphanumeric characters or hyphens'),
  handleValidationErrors
];

// Quest type validation
const validQuestTypes = ['swap-somi-wsomi', 'domain-purchase', 'nft-mint', 'game-play'];
export const validateQuestType = [
  param('type')
    .isIn(validQuestTypes)
    .withMessage(`Quest type must be one of: ${validQuestTypes.join(', ')}`),
  handleValidationErrors
];

// DeFi validations
const validCurrencies = ['ETH', 'USDC', 'TKN'];

export const validateSwapQuoteQuery = [
  query('from')
    .isIn(validCurrencies)
    .withMessage(`from must be one of: ${validCurrencies.join(', ')}`),
  query('to')
    .isIn(validCurrencies)
    .withMessage(`to must be one of: ${validCurrencies.join(', ')}`),
  query('amount')
    .isFloat({ gt: 0 })
    .withMessage('amount must be a number greater than 0'),
  handleValidationErrors
];

export const validateSwapExecuteBody = [
  body('from')
    .isIn(validCurrencies)
    .withMessage(`from must be one of: ${validCurrencies.join(', ')}`),
  body('to')
    .isIn(validCurrencies)
    .withMessage(`to must be one of: ${validCurrencies.join(', ')}`),
  body('amount')
    .isFloat({ gt: 0 })
    .withMessage('amount must be a number greater than 0'),
  body('playerId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('playerId must be a non-empty string'),
  handleValidationErrors
];

export const validateLendingDepositBody = [
  body('poolId')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('poolId is required'),
  body('amount')
    .isFloat({ gt: 0 })
    .withMessage('amount must be a number greater than 0'),
  body('playerId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('playerId must be a non-empty string'),
  handleValidationErrors
];

export const validateNftMintBody = [
  body('collectionId')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('collectionId is required'),
  body('playerId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('playerId must be a non-empty string'),
  handleValidationErrors
];

export const validateFaucetPlayer = [
  query('playerId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('playerId must be a non-empty string'),
  handleValidationErrors
];

export const validateFaucetClaimBody = [
  body('playerId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('playerId must be a non-empty string'),
  handleValidationErrors
];
