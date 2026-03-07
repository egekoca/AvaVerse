/**
 * User Model
 * Handles database interactions and business logic for player profiles
 */
import { supabase } from '../config/supabase.js';

export class User {
  constructor(data) {
    this.id = data.id;
    this.wallet_address = data.wallet_address;
    this.domain_name = data.domain_name || null;
    this.xp = data.xp || 0;
    this.level = data.level || 1;
    this.avatar = data.avatar || 'titan-mech';
    this.nfts = data.nfts || [];
    this.stats = data.stats || {
      swapsCompleted: 0,
      bridgeActions: 0,
      lendingActions: 0,
      nftsMinted: 0,
      gamesPlayed: 0
    };
    this.achievements = data.achievements || [];
    this.visual_config = data.visual_config || {
      lightColor: '#00ffff', // Default Neon Blue
      modelType: 'standard',
      aura: 'none'
    };
    this.created_at = data.created_at;
    this.last_login = data.last_login;
  }

  /**
   * Find user by wallet address or create new one.
   * @returns {{ user: User, isNewUser: boolean }}
   */
  static async findOrCreate(walletAddress) {
    const normalizedAddress = walletAddress.toLowerCase();

    // Try to find
    const { data: existingUser, error: findError } = await supabase
      .from('users')
      .select('*')
      .eq('wallet_address', normalizedAddress)
      .single();

    if (existingUser) {
      // Update last login (ignore errors for this non-critical operation)
      try {
        await supabase
          .from('users')
          .update({ last_login: new Date().toISOString() })
          .eq('id', existingUser.id);
      } catch (updateError) {
        console.warn('Failed to update last_login, continuing:', updateError);
      }
      return { user: new User(existingUser), isNewUser: false };
    }

    // Only throw error if it's not a "not found" error
    // PGRST116 is "Row not found" - this is expected for new users
    // Network errors (ENOTFOUND, etc.) should still allow creation attempt
    if (findError && findError.code === 'PGRST116') {
      // Row not found - proceed to create
    } else if (findError) {
      // For other errors (including network errors), log but still try to create
      // This handles cases where find fails but insert might succeed
      console.warn('Error finding user, will attempt to create:', {
        code: findError.code,
        message: findError.message,
        details: findError.details
      });
    }

    // Create new user
    const newUser = {
      wallet_address: normalizedAddress,
      xp: 0,
      level: 1,
      stats: {
        swapsCompleted: 0,
        bridgeActions: 0,
        lendingActions: 0,
        nftsMinted: 0,
        gamesPlayed: 0
      },
      visual_config: {
        lightColor: '#00ffff',
        modelType: 'standard',
        aura: 'none'
      }
    };

    const { data: createdUser, error: createError } = await supabase
      .from('users')
      .insert([newUser])
      .select()
      .single();

    if (createError) {
      console.error('Error creating user:', {
        code: createError.code,
        message: createError.message,
        details: createError.details,
        hint: createError.hint
      });
      throw createError;
    }

    return { user: new User(createdUser), isNewUser: true };
  }

  /**
   * Find user by wallet address
   */
  static async findByAddress(walletAddress) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('wallet_address', walletAddress.toLowerCase())
        .single();

      // PGRST116 is "Row not found" - this is expected for non-existent users
      if (error && error.code === 'PGRST116') {
        return null;
      }

      // For other errors (network, etc.), log and return null
      if (error) {
        console.warn('Error finding user by address:', {
          code: error.code,
          message: error.message,
          details: error.details
        });
        return null;
      }

      if (!data) {
        return null;
      }

      return new User(data);
    } catch (error) {
      // Catch any unexpected errors (network failures, etc.)
      console.warn('Unexpected error in findByAddress:', {
        message: error.message,
        details: error.details
      });
      return null;
    }
  }

  /**
   * Get user level by wallet address (strict for server-side logic)
   * - Returns null if user doesn't exist (PGRST116)
   * - Throws on other errors (so callers don't silently miscompute)
   *
   * @param {string} walletAddress
   * @returns {Promise<number|null>}
   */
  static async getLevelByAddress(walletAddress) {
    const normalizedAddress = walletAddress.toLowerCase();
    const { data, error } = await supabase
      .from('users')
      .select('level')
      .eq('wallet_address', normalizedAddress)
      .single();

    if (error && error.code === 'PGRST116') {
      return null;
    }
    if (error) {
      throw error;
    }
    if (!data) return null;
    return typeof data.level === 'number' ? data.level : Number(data.level);
  }

  /**
   * Update the user's .somi domain name
   */
  async updateDomainName(domainName) {
    const cleanDomain = domainName ? domainName.replace(/\.somi$/i, '').toLowerCase() : null;
    this.domain_name = cleanDomain;

    const { error } = await supabase
      .from('users')
      .update({ domain_name: cleanDomain })
      .eq('id', this.id);

    if (error) {
      console.warn('Failed to update domain_name:', error.message);
    }
    return this;
  }

  /**
   * Static: update domain by wallet address (used in auth flow)
   */
  static async updateDomainByAddress(walletAddress, domainName) {
    const cleanDomain = domainName ? domainName.replace(/\.somi$/i, '').toLowerCase() : null;
    const { error } = await supabase
      .from('users')
      .update({ domain_name: cleanDomain })
      .eq('wallet_address', walletAddress.toLowerCase());
    if (error) {
      console.warn('Failed to update domain by address:', error.message);
    }
  }

  /**
   * Get domain names for a batch of wallet addresses (for leaderboard enrichment)
   */
  static async getDomainsByAddresses(addresses) {
    if (!addresses || addresses.length === 0) return {};
    const normalized = addresses.map(a => a.toLowerCase());
    const { data, error } = await supabase
      .from('users')
      .select('wallet_address, domain_name')
      .in('wallet_address', normalized)
      .not('domain_name', 'is', null);

    if (error) {
      console.warn('getDomainsByAddresses error:', error.message);
      return {};
    }
    const map = {};
    (data || []).forEach(u => {
      if (u.domain_name) {
        map[u.wallet_address.toLowerCase()] = u.domain_name;
      }
    });
    return map;
  }

  /**
   * Get Leaderboard with pagination (sorted by XP descending).
   * @param {number} limit - Page size (default 20)
   * @param {number} offset - Number of rows to skip (default 0)
   * @returns {{ items: Array<{ rank, address, fullAddress, domainName, level, xp }>, total: number }}
   */
  static async getLeaderboard(limit = 20, offset = 0) {
    const from = Math.max(0, offset);
    const to = Math.max(0, offset + limit - 1);

    const { data, error, count } = await supabase
      .from('users')
      .select('wallet_address, domain_name, xp, level', { count: 'exact' })
      .order('xp', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Leaderboard error:', error);
      return { items: [], total: 0 };
    }

    const total = typeof count === 'number' ? count : (data?.length ?? 0);
    const items = (data || []).map((u, i) => ({
      rank: from + i + 1,
      address: `${u.wallet_address.slice(0, 6)}...${u.wallet_address.slice(-4)}`,
      fullAddress: u.wallet_address,
      domainName: u.domain_name || null,
      level: u.level,
      xp: u.xp
    }));

    const addresses = items.map((i) => i.fullAddress).filter(Boolean);
    const costumeMap = await User.getOwnedCostumesByAddresses(addresses);
    items.forEach((item) => {
      const key = (item.fullAddress || '').toLowerCase();
      item.ownedCostumeIds = costumeMap.get(key) || [];
    });

    return { items, total };
  }

  /**
   * Get owned costume IDs per address (for leaderboard display).
   * @param {string[]} addresses - Wallet addresses (any case)
   * @returns {Promise<Map<string, string[]>>} Map of address (lowercase) -> costume_id[]
   */
  static async getOwnedCostumesByAddresses(addresses) {
    if (!addresses || addresses.length === 0) return new Map();
    const normalized = [...new Set(addresses.map((a) => String(a).toLowerCase().trim()).filter(Boolean))];
    const { data, error } = await supabase
      .from('costume_purchases')
      .select('player_address, costume_id')
      .in('player_address', normalized);

    if (error) {
      console.warn('getOwnedCostumesByAddresses error:', error.message);
      return new Map();
    }

    const map = new Map();
    (data || []).forEach((row) => {
      const key = (row.player_address || '').toLowerCase();
      if (!map.has(key)) map.set(key, []);
      const list = map.get(key);
      if (!list.includes(row.costume_id)) list.push(row.costume_id);
    });
    return map;
  }

  /**
   * Get rank and profile for a wallet address (for "your position" when not in current page).
   * @param {string} walletAddress - Wallet address (case-insensitive)
   * @returns {Promise<{ rank: number, fullAddress: string, domainName: string|null, level: number, xp: number }|null>}
   */
  static async getRankByAddress(walletAddress) {
    if (!walletAddress || typeof walletAddress !== 'string') return null;
    const addr = walletAddress.toLowerCase().trim();
    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select('wallet_address, domain_name, xp, level')
      .eq('wallet_address', addr)
      .single();

    if (userError || !userRow) return null;

    const { count, error: countError } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .gt('xp', userRow.xp);

    if (countError) return null;
    const rank = typeof count === 'number' ? count + 1 : 1;

    const costumeMap = await User.getOwnedCostumesByAddresses([userRow.wallet_address]);
    const ownedCostumeIds = costumeMap.get(addr) || [];

    return {
      rank,
      fullAddress: userRow.wallet_address,
      domainName: userRow.domain_name || null,
      level: Number(userRow.level) || 1,
      xp: Number(userRow.xp) || 0,
      ownedCostumeIds
    };
  }

  /**
   * Update XP and Level
   * Contains logic for visual changes based on level
   */
  async addXP(amount) {
    this.xp += amount;
    this.level = this.calculateLevel(this.xp);
    this.updateVisuals();

    const { error } = await supabase
      .from('users')
      .update({
        xp: this.xp,
        level: this.level,
        visual_config: this.visual_config
      })
      .eq('id', this.id);

    if (error) throw error;
    return this;
  }

  /**
   * Update User Position
   * DISABLED: Position saving is disabled for performance
   */
  async updatePosition(pos) {
    // Position saving is disabled (and DB column can be removed)
    // Keep API backward-compatible: just return a default position.
    return { x: 0, y: 0, z: 0 };
  }

  /**
   * Logic to determine character appearance based on stats
   */
  updateVisuals() {
    // Level-based color system
    if (this.level >= 10) {
      // Level 10+: Neon Red
      this.visual_config.lightColor = '#ff0044'; // Neon Red
      this.visual_config.aura = 'strong_pulse';
    } else if (this.level >= 7) {
      // Level 7-9: Neon Red (same as Bridge building: 0xff0022)
      this.visual_config.lightColor = '#ff0022'; // Neon Red
      this.visual_config.aura = 'medium_pulse';
    } else if (this.level >= 3) {
      // Level 3-6: Neon Orange
      this.visual_config.lightColor = '#ffaa00'; // Neon Orange
      this.visual_config.aura = 'weak_pulse';
    } else {
      // Level 1-2: Default Cyan
      this.visual_config.lightColor = '#00ffff'; // Neon Cyan
      this.visual_config.aura = 'none';
    }

    // Level 20+ changes model type (Example)
    if (this.level >= 20) {
      this.visual_config.modelType = 'cyber_elite';
    }
  }

  calculateLevel(xp) {
    let level = 1;
    let requiredXP = 0;
    while (xp >= requiredXP) {
      level++;
      requiredXP = level * (level - 1) * 50;
    }
    return level - 1;
  }

  /**
   * Add NFT
   */
  async addNFT(nftData) {
    const newNFT = {
      ...nftData,
      id: `nft_${Date.now()}`,
      mintedAt: new Date().toISOString()
    };
    
    this.nfts.push(newNFT);
    this.stats.nftsMinted++;

    const { error } = await supabase
      .from('users')
      .update({
        nfts: this.nfts,
        stats: this.stats
      })
      .eq('id', this.id);

    if (error) throw error;
    return newNFT;
  }

  /**
   * Update Stats
   */
  async updateStat(statKey, increment = 1) {
    // Backward-compatible: if the key doesn't exist on older rows, initialize it.
    if (this.stats[statKey] === undefined || this.stats[statKey] === null) {
      this.stats[statKey] = 0;
    }

    // Only increment numeric stats
    const current = Number(this.stats[statKey]);
    const inc = Number(increment);
    this.stats[statKey] = Number.isFinite(current) ? current + (Number.isFinite(inc) ? inc : 1) : (Number.isFinite(inc) ? inc : 1);

    const { error } = await supabase
      .from('users')
      .update({ stats: this.stats })
      .eq('id', this.id);

    if (error) throw error;
    return this.stats;
  }

  /**
   * Update Visual Config (costume/appearance)
   */
  async updateVisualConfig(newVisualConfig) {
    // Merge with existing visual_config
    this.visual_config = {
      ...this.visual_config,
      ...newVisualConfig
    };

    const { data, error } = await supabase
      .from('users')
      .update({ visual_config: this.visual_config })
      .eq('id', this.id)
      .select()
      .single();

    if (error) throw error;
    return new User(data);
  }
}
