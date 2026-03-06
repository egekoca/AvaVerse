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
 * router.post('/me/claim-reward', ProfileController.claimReward);
 * ```
 */
import { User } from '../models/User.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';
import { resolvePrimaryDomain } from '../utils/domainResolver.js';
import { verifyTransaction, recordVerifiedTransaction } from '../utils/txVerifier.js';
import { QuestActivity } from '../models/QuestActivity.js';
import { supabase } from '../config/supabase.js';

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
    const MAX_RANK = 100;
    const rawLimit = parseInt(req.query.limit, 10);
    const rawOffset = parseInt(req.query.offset, 10);

    let limit = Math.min(100, Math.max(1, Number.isNaN(rawLimit) ? 20 : rawLimit));
    let offset = Math.max(0, Number.isNaN(rawOffset) ? 0 : rawOffset);

    // Clamp to top MAX_RANK entries overall
    if (offset >= MAX_RANK) {
      const meAddressEarly = typeof req.query.me === 'string' ? req.query.me.trim() : null;
      let meEarly = null;
      if (meAddressEarly) {
        try {
          meEarly = await User.getRankByAddress(meAddressEarly);
        } catch (e) {
          // ignore, will be handled below if needed
        }
      }
      return res.json({ items: [], total: MAX_RANK, me: meEarly || undefined });
    }

    if (offset + limit > MAX_RANK) {
      limit = MAX_RANK - offset;
    }

    const meAddress = typeof req.query.me === 'string' ? req.query.me.trim() : null;

    try {
      const { items, total } = await User.getLeaderboard(limit, offset);
      let me = null;
      if (meAddress) {
        me = await User.getRankByAddress(meAddress);
      }
      const cappedTotal = Math.min(total, MAX_RANK);
      res.json({ items, total: cappedTotal, me: me || undefined });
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

  /**
   * Get XP reward for swap/wrap/unwrap based on SOMI-equivalent amount.
   * Tiers: 0-2 → 10, 2.01-4 → 20, 4.01-6 → 30, 6.01-8 → 40, 8.01-10 → 50, 10+ → 75.
   * @param {number} somiAmount - Transaction size in SOMI terms
   * @returns {number}
   */
  static getSwapXpForSomiAmount(somiAmount) {
    const n = Number(somiAmount);
    if (!Number.isFinite(n) || n <= 0) return 10;
    if (n <= 2) return 10;
    if (n <= 4) return 20;
    if (n <= 6) return 30;
    if (n <= 8) return 40;
    if (n <= 10) return 50;
    return 75;
  }

  // ── Reward configuration (server-side, not exposed to client) ──
  // swap/wrap/unwrap use dynamic XP from getSwapXpForSomiAmount(metadata.somiAmount)
  static REWARD_CONFIG = {
    swap:              { xp: null, stat: 'swapsCompleted' },  // dynamic from metadata.somiAmount
    wrap:              { xp: null, stat: 'swapsCompleted' },
    unwrap:            { xp: null, stat: 'swapsCompleted' },
    bridge:            { xp: 50,  stat: 'bridgeActions' },
    lending_deposit:   { xp: 75,  stat: 'lendingActions' },
    lending_withdraw:  { xp: 50,  stat: 'lendingActions' },
    nft_mint:          { xp: 1000,  stat: 'nftsMinted' },
  };

  /**
   * Daily XP caps for lending actions (per action type).
   * These are applied based on total XP granted today for that specific action type.
   */
  static LENDING_DAILY_XP_CAPS = {
    lending_deposit: 150,
    lending_withdraw: 100,
  };

  /**
   * Get how much XP the user has already earned today for a specific lending action.
   * Uses the verified_transactions table and created_at timestamp (UTC day).
   *
   * @param {string} walletAddress
   * @param {string} actionType - 'lending_deposit' or 'lending_withdraw'
   * @returns {Promise<number>}
   */
  static async getTodayLendingXpTotal(walletAddress, actionType) {
    if (!supabase) return 0;

    try {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);

      const { data, error } = await supabase
        .from('verified_transactions')
        .select('xp_granted')
        .eq('wallet_address', walletAddress.toLowerCase())
        .eq('action_type', actionType)
        .gte('created_at', startOfDay.toISOString());

      if (error) {
        console.warn('[ProfileController] Failed to fetch lending XP daily total:', error.message);
        return 0;
      }

      if (!data || !Array.isArray(data)) return 0;

      const total = data.reduce((sum, row) => sum + (Number(row.xp_granted) || 0), 0);
      return total;
    } catch (e) {
      console.warn('[ProfileController] Exception while fetching lending XP daily total:', e.message);
      return 0;
    }
  }

  /**
   * Get current user's lending daily XP status (for UI: e.g. 75/150 Daily Limit).
   * GET /api/profile/me/lending-xp — requires authenticateToken.
   */
  static async getLendingXpStatus(req, res) {
    const walletAddress = req.user?.walletAddress;
    if (!walletAddress) {
      return res.status(401).json({ error: 'Wallet address required' });
    }
    try {
      const depositToday = await ProfileController.getTodayLendingXpTotal(walletAddress, 'lending_deposit');
      const withdrawToday = await ProfileController.getTodayLendingXpTotal(walletAddress, 'lending_withdraw');
      const caps = ProfileController.LENDING_DAILY_XP_CAPS;
      res.json({
        deposit: { xpToday: depositToday, cap: caps.lending_deposit },
        withdraw: { xpToday: withdrawToday, cap: caps.lending_withdraw },
      });
    } catch (error) {
      logError(error, 'ProfileController.getLendingXpStatus');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }

  /**
   * Claim reward for a verified on-chain transaction.
   * Verifies the tx hash on-chain, checks dedup, grants XP + stat, logs quest activity.
   *
   * POST /api/profile/me/claim-reward
   * Body: { txHash, actionType, metadata? }
   * Requires: authenticateToken (wallet address from JWT)
   *
   * Response: { xp, level, stat, statValue, actionType }
   */
  static async claimReward(req, res) {
    const walletAddress = req.user.walletAddress;
    const { txHash, actionType, metadata } = req.body;

    if (!txHash || !actionType) {
      return res.status(400).json({ error: 'txHash and actionType are required' });
    }

    const rewardDef = ProfileController.REWARD_CONFIG[actionType];
    if (!rewardDef) {
      return res.status(400).json({ error: `Invalid actionType: ${actionType}` });
    }

    // 1. Verify transaction on-chain + dedup check
    const verification = await verifyTransaction(txHash, walletAddress);
    if (!verification.valid) {
      const status = verification.error === 'Transaction already claimed' ? 409 : 400;
      return res.status(status).json({ error: verification.error });
    }

    try {
      const user = await User.findByAddress(walletAddress);
      if (!user) {
        return res.status(404).json({ error: 'Profile not found' });
      }

      // 2. Determine how much XP to grant (apply daily lending XP caps if needed)
      let xpToGrant = rewardDef.xp;
      if (actionType === 'swap' || actionType === 'wrap' || actionType === 'unwrap') {
        const somiAmount = metadata?.somiAmount != null ? Number(metadata.somiAmount) : 0;
        xpToGrant = ProfileController.getSwapXpForSomiAmount(somiAmount);
      }

      let lendingXpToday = null;
      let lendingXpCap = null;

      if (actionType === 'lending_deposit' || actionType === 'lending_withdraw') {
        const cap = ProfileController.LENDING_DAILY_XP_CAPS[actionType];
        if (typeof cap === 'number' && cap > 0) {
          const todayTotal = await ProfileController.getTodayLendingXpTotal(walletAddress, actionType);
          const remaining = cap - todayTotal;
          if (remaining <= 0) {
            xpToGrant = 0;
          } else if (remaining < xpToGrant) {
            xpToGrant = remaining;
          }
          lendingXpToday = Math.min(cap, Math.max(0, todayTotal + xpToGrant));
          lendingXpCap = cap;
        }
      }

      // 3. Grant XP (if any)
      let updatedUser = user;
      if (xpToGrant > 0) {
        updatedUser = await user.addXP(xpToGrant);
      }

      // 4. Update stat
      let statValue = null;
      if (rewardDef.stat) {
        const stats = await updatedUser.updateStat(rewardDef.stat, 1);
        statValue = stats[rewardDef.stat];
      }

      // 5. Record in dedup table (store actual XP granted after limit)
      await recordVerifiedTransaction(
        txHash,
        walletAddress,
        actionType,
        xpToGrant,
        rewardDef.stat
      );

      // 6. Log quest activity (non-blocking)
      try {
        let questActivityType = actionType;
        // Map action types to quest activity types
        if (actionType === 'swap' || actionType === 'wrap' || actionType === 'unwrap') {
          const from = metadata?.fromToken?.toLowerCase() || '';
          const to = metadata?.toToken?.toLowerCase() || '';
          questActivityType = `swap_${from}_${to}`;
        } else if (actionType === 'nft_mint') {
          questActivityType = 'nft_mint';
        } else if (actionType.startsWith('lending')) {
          questActivityType = 'lending';
        }
        await QuestActivity.logActivity(walletAddress, questActivityType, {
          ...metadata,
          txHash,
          xpGranted: xpToGrant,
        });
      } catch (e) {
        console.warn('[claimReward] Failed to log quest activity:', e?.message || e);
      }

      res.json({
        xp: updatedUser.xp,
        level: updatedUser.level,
        added: xpToGrant,
        xpGranted: xpToGrant,
        stat: rewardDef.stat,
        statKey: rewardDef.stat,
        statValue,
        stats: updatedUser.stats,
        actionType,
        visual_config: updatedUser.visual_config,
        ...(lendingXpCap != null && {
          lendingXpToday,
          lendingXpCap,
        }),
      });
    } catch (error) {
      logError(error, 'ProfileController.claimReward');
      res.status(500).json(formatErrorResponse('Internal server error', error.message));
    }
  }
}

export default ProfileController;
