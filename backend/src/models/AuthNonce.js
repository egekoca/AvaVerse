/**
 * AuthNonce Model
 * Handles nonce storage and validation for Web3 authentication
 */
import { supabase } from '../config/supabase.js';
import crypto from 'crypto';

export class AuthNonce {
  constructor(data) {
    this.id = data.id;
    this.wallet_address = data.wallet_address;
    this.nonce = data.nonce;
    this.expires_at = data.expires_at;
    this.used = data.used || false;
    this.created_at = data.created_at;
  }

  /**
   * Create a new nonce for a wallet address
   * @param {string} walletAddress - Wallet address
   * @param {number} expiryMinutes - Expiry time in minutes (default: 5)
   * @returns {Promise<AuthNonce>}
   */
  static async create(walletAddress, expiryMinutes = 5) {
    const normalizedAddress = walletAddress.toLowerCase();
    
    // Generate cryptographically secure random nonce (64 bytes = 128 hex chars)
    const nonceBytes = crypto.randomBytes(32);
    const nonce = nonceBytes.toString('hex');
    
    // Calculate expiry time
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);

    // SECURITY: Limit active nonces per address (max 3 in last 5 minutes)
    const fiveMinutesAgo = new Date();
    fiveMinutesAgo.setMinutes(fiveMinutesAgo.getMinutes() - 5);
    
    const { data: existingNonces } = await supabase
      .from('auth_nonces')
      .select('id')
      .eq('wallet_address', normalizedAddress)
      .eq('used', false)
      .gte('expires_at', fiveMinutesAgo.toISOString());
    
    // If too many active nonces, delete oldest ones
    if (existingNonces && existingNonces.length >= 3) {
      const toDelete = existingNonces.slice(0, existingNonces.length - 2);
      const idsToDelete = toDelete.map(n => n.id);
      await supabase
        .from('auth_nonces')
        .delete()
        .in('id', idsToDelete);
    }

    // Delete expired nonces for this address
    await supabase
      .from('auth_nonces')
      .delete()
      .eq('wallet_address', normalizedAddress)
      .lt('expires_at', new Date().toISOString());

    // Insert new nonce
    const { data, error } = await supabase
      .from('auth_nonces')
      .insert([{
        wallet_address: normalizedAddress,
        nonce,
        expires_at: expiresAt.toISOString(),
        used: false
      }])
      .select()
      .single();

    if (error) {
      console.error('Error creating nonce:', {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
      });
      
      // If RLS error, provide helpful message
      if (error.code === '42501' || error.message?.includes('permission denied') || error.message?.includes('RLS')) {
        throw new Error('RLS policy error: Backend must use SUPABASE_SERVICE_ROLE_KEY instead of SUPABASE_ANON_KEY. Check your .env file.');
      }
      
      throw error;
    }

    return new AuthNonce(data);
  }

  /**
   * Find and validate a nonce
   * @param {string} walletAddress - Wallet address
   * @param {string} nonce - Nonce string
   * @returns {Promise<AuthNonce|null>}
   */
  static async findAndValidate(walletAddress, nonce) {
    const normalizedAddress = walletAddress.toLowerCase();

    const { data, error } = await supabase
      .from('auth_nonces')
      .select('*')
      .eq('wallet_address', normalizedAddress)
      .eq('nonce', nonce)
      .single();

    if (error || !data) {
      return null;
    }

    const authNonce = new AuthNonce(data);

    // Check if expired
    if (new Date(authNonce.expires_at) < new Date()) {
      return null;
    }

    // Check if already used
    if (authNonce.used) {
      return null;
    }

    return authNonce;
  }

  /**
   * Mark nonce as used
   * @returns {Promise<void>}
   */
  async markAsUsed() {
    const { error } = await supabase
      .from('auth_nonces')
      .update({ used: true })
      .eq('id', this.id);

    if (error) {
      console.error('Error marking nonce as used:', error);
      throw error;
    }

    this.used = true;
  }

  /**
   * Cleanup expired nonces (utility method)
   * @returns {Promise<number>} Number of deleted nonces
   */
  static async cleanupExpired() {
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
      .from('auth_nonces')
      .delete()
      .lt('expires_at', now)
      .select();

    if (error) {
      console.error('Error cleaning up expired nonces:', error);
      return 0;
    }

    return data?.length || 0;
  }
}
