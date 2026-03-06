/**
 * ProfileController
 * Handles profile-related operations using Supabase via User model
 * 
 * @class ProfileController
 * @description Controller for managing user profiles, XP, NFTs, stats, and leaderboard.
 * All methods are static and handle HTTP requests/responses for profile-related endpoints.
 * 
 * @example
 * ```javascript
 * router.get('/:address', ProfileController.getProfile);
 * router.post('/:address/xp', ProfileController.addXP);
 * ```
 */
import { User } from '../models/User.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';
import { resolvePrimaryDomain } from '../utils/domainResolver.js';

export class ProfileController {
  /**
   * Get profile by wallet address
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Retrieves a user profile by wallet address. Returns 404 if profile not found,
   * 400 if address is missing, or 500 on server error.
   * 
   * @example
   * GET /api/profile/0x1234...
   * Response: { id, wallet_address, xp, level, ... }
   */
  static async getProfile(req, res) {
    const { address } = req.params;
    
    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const user = await User.findByAddress(address);

      if (!user) {
        return res.status(404).json(formatErrorResponse('Profile not found', null, 404));
      }

      res.json(user);
    } catch (error) {
      logError(error, 'ProfileController.getProfile');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Create or update profile (Login/Connect)
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Creates a new profile or updates last_login timestamp for existing profile.
   * Returns 400 if address is missing, or 500 on server error.
   * 
   * @example
   * POST /api/profile/0x1234...
   * Response: { id, wallet_address, xp, level, ... }
   */
  static async createOrUpdateProfile(req, res) {
    // SECURITY: Get wallet address from JWT token (req.user), not URL params
    // This prevents wallet addresses from appearing in server logs, browser history, and referrer headers
    const address = req.user?.walletAddress;

    if (!address) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Wallet address not found in token' });
    }

    try {
      const { user } = await User.findOrCreate(address);
      res.json(user);
    } catch (error) {
      console.error('Create/Update Profile Error:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      
      // Check if it's a network/connection error
      if (error.message && error.message.includes('fetch failed')) {
        return res.status(503).json(formatErrorResponse('Database connection failed', error.message, 503));
      }
      
      // Check if it's a duplicate key error (user already exists)
      if (error.code === '23505') {
        // Try to fetch the existing user
        try {
          const existingUser = await User.findByAddress(address);
          if (existingUser) {
            return res.json(existingUser);
          }
        } catch (fetchError) {
          logError(fetchError, 'ProfileController.createOrUpdateProfile (fetch existing user)');
        }
      }
      
      res.status(500).json(formatErrorResponse('Failed to create or update profile', error.message));
    }
  }

  /**
   * Add XP to profile
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} req.body - Request body
   * @param {number} req.body.amount - XP amount to add
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Adds experience points to a user profile and updates level if threshold is reached.
   * Returns updated XP, level, and visual_config. Returns 404 if profile not found,
   * 400 if address or amount is invalid, or 500 on server error.
   * 
   * @example
   * POST /api/profile/0x1234.../xp
   * Body: { amount: 100 }
   * Response: { xp: 150, level: 2, added: 100, visual_config: {...} }
   */
  static async addXP(req, res) {
    const { address } = req.params;
    const { amount } = req.body;

    if (!address || typeof amount !== 'number') {
      return res.status(400).json({ error: 'Wallet address and XP amount required' });
    }

    try {
      let user = await User.findByAddress(address);
      
      if (!user) {
        return res.status(404).json({ error: 'Profile not found' });
      }

      user = await user.addXP(amount);

      res.json({
        xp: user.xp,
        level: user.level,
        added: amount,
        visual_config: user.visual_config // Return visual updates
      });
    } catch (error) {
      logError(error, 'ProfileController.addXP');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Update visual config (costume/appearance)
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} req.body - Request body
   * @param {Object} req.body.visual_config - Visual configuration object
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Updates user's visual configuration (costume colors, model type, aura).
   * Returns updated visual_config. Returns 404 if profile not found,
   * 400 if address or visual_config is missing, or 500 on server error.
   * 
   * @example
   * PUT /api/profile/0x1234.../visual-config
   * Body: { visual_config: { lightColor: '#ff0022', modelType: 'legendary', aura: 'fire' } }
   * Response: { visual_config: {...} }
   */
  static async updateVisualConfig(req, res) {
    const { address } = req.params;
    const { visual_config } = req.body;

    if (!address || !visual_config) {
      return res.status(400).json({ error: 'Wallet address and visual_config required' });
    }

    try {
      let user = await User.findByAddress(address);
      
      if (!user) {
        return res.status(404).json({ error: 'Profile not found' });
      }

      user = await user.updateVisualConfig(visual_config);

      res.json({
        visual_config: user.visual_config
      });
    } catch (error) {
      logError(error, 'ProfileController.updateVisualConfig');
      res.status(500).json(formatErrorResponse('Failed to update visual config', error.message));
    }
  }

  /**
   * Add NFT to profile
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} req.body - Request body (NFT data)
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Adds an NFT to a user's profile. Returns 404 if profile not found,
   * 400 if address or NFT data is missing, or 500 on server error.
   * 
   * @example
   * POST /api/profile/0x1234.../nfts
   * Body: { tokenId: 1, contract: '0x...', ... }
   * Response: { id, tokenId, contract, ... }
   */
  static async addNFT(req, res) {
    const { address } = req.params;
    const nft = req.body;

    if (!address || !nft) {
      return res.status(400).json({ error: 'Wallet address and NFT data required' });
    }

    try {
      let user = await User.findByAddress(address);

      if (!user) {
        return res.status(404).json(formatErrorResponse('Profile not found', null, 404));
      }

      const newNFT = await user.addNFT(nft);
      res.json(newNFT);
    } catch (error) {
      logError(error, 'ProfileController.addNFT');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Update stats
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} req.body - Request body
   * @param {string} req.body.stat - Stat key to update (e.g., 'swapsCompleted', 'lendingActions')
   * @param {number} [req.body.increment=1] - Increment amount (default: 1)
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Updates a specific stat for a user profile. Returns 404 if profile not found,
   * 400 if address or stat key is missing, or 500 on server error.
   * 
   * @example
   * POST /api/profile/0x1234.../stats
   * Body: { stat: 'swapsCompleted', increment: 1 }
   * Response: { swapsCompleted: 5, lendingActions: 2, ... }
   */
  static async updateStats(req, res) {
    const { address } = req.params;
    const { stat, increment = 1 } = req.body;

    if (!address || !stat) {
      return res.status(400).json({ error: 'Wallet address and stat key required' });
    }

    try {
      let user = await User.findByAddress(address);

      if (!user) {
        return res.status(404).json(formatErrorResponse('Profile not found', null, 404));
      }

      const stats = await user.updateStat(stat, increment);
      res.json(stats);
    } catch (error) {
      logError(error, 'ProfileController.updateStats');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Update Position
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} req.body - Request body
   * @param {number} req.body.x - X coordinate
   * @param {number} [req.body.y=0] - Y coordinate (default: 0)
   * @param {number} req.body.z - Z coordinate
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Updates the player's position in the 3D world. Returns 404 if profile not found,
   * 400 if address or position (x, z) is missing, or 500 on server error.
   * 
   * @example
   * POST /api/profile/0x1234.../position
   * Body: { x: 10, y: 0, z: 20 }
   * Response: { x: 10, y: 0, z: 20 }
   */
  static async updatePosition(req, res) {
    const { address } = req.params;
    const { x, y, z } = req.body;

    if (!address || x === undefined || z === undefined) {
      return res.status(400).json({ error: 'Wallet address and position (x, z) required' });
    }

    try {
      let user = await User.findByAddress(address);

      if (!user) {
        return res.status(404).json(formatErrorResponse('Profile not found', null, 404));
      }

      const newPos = await user.updatePosition({ x, y: y || 0, z });
      res.json(newPos);
    } catch (error) {
      logError(error, 'ProfileController.updatePosition');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Get leaderboard
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.query - Query parameters
   * @param {number} [req.query.limit=10] - Number of entries to return (default: 10)
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Retrieves the top users by XP. Returns 500 on server error.
   * 
   * @example
   * GET /api/profile/leaderboard?limit=20
   * Response: [{ wallet_address, xp, level, ... }, ...]
   */
  static async getLeaderboard(req, res) {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const meAddress = typeof req.query.me === 'string' ? req.query.me.trim() : null;

    try {
      const { items, total } = await User.getLeaderboard(limit, offset);
      let me = null;
      if (meAddress) {
        me = await User.getRankByAddress(meAddress);
      }
      res.json({ items, total, me: me || undefined });
    } catch (error) {
      logError(error, 'ProfileController.getLeaderboard');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Get Somnia Domain (.somi) for wallet address
   * Proxies request to somnia.domains API to avoid CORS issues
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Retrieves the primary .somi domain for a wallet address by proxying
   * the request to somnia.domains API. Returns empty result if domain not found or API fails.
   * Returns 400 if address is missing.
   * 
   * @example
   * GET /api/profile/domain/0x1234...
   * Response: { wallet: '0x1234...', primaryDomain: 'mydomain.somi', hasPrimary: true }
   */
  /**
   * POST /api/profile/me/refresh-domain
   * Re-resolve the authenticated user's .somi domain from Somnia API and persist it.
   */
  static async refreshDomain(req, res) {
    try {
      const walletAddress = req.user.walletAddress;
      if (!walletAddress) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const domain = await resolvePrimaryDomain(walletAddress);
      await User.updateDomainByAddress(walletAddress, domain);

      return res.json({
        domainName: domain || null,
        updated: true,
      });
    } catch (error) {
      logError(error, 'ProfileController.refreshDomain');
      res.status(500).json(formatErrorResponse('Failed to refresh domain', error.message));
    }
  }

  static async getSomniaDomain(req, res) {
    // SECURITY: Get address from POST body, not URL params
    // This prevents wallet addresses from appearing in server logs, browser history, and referrer headers
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const apiUrl = `https://api.somnia.domains/api/primary-domain/${address}`;
      
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        // API returned an error, return empty result
        return res.json({
          wallet: address,
          primaryDomain: null,
          hasPrimary: false
        });
      }

      const data = await response.json();
      
      // Forward the response
      res.json({
        wallet: data.wallet || address,
        primaryDomain: data.primaryDomain || null,
        hasPrimary: data.hasPrimary || false
      });
    } catch (error) {
      logError(error, 'ProfileController.getSomniaDomain');
      // Return empty result on error (don't fail the whole request)
      res.json({
        wallet: address,
        primaryDomain: null,
        hasPrimary: false
      });
    }
  }
}

export default ProfileController;
