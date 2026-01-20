/**
 * QuestActivity Model
 * Handles database interactions for quest activities
 */
import { supabase } from '../config/supabase.js';

export class QuestActivity {
  /**
   * Log a quest activity
   * 
   * @param {string} walletAddress - User wallet address
   * @param {string} activityType - Activity type ('swap_somi_wsomi', 'domain_purchase', 'nft_mint', 'game_play')
   * @param {Object} metadata - Additional metadata (amount, domain_name, nft_id, game_type, tx_hash, etc.)
   * @returns {Promise<Object>} Created activity record
   */
  static async logActivity(walletAddress, activityType, metadata = {}) {
    const normalizedAddress = walletAddress.toLowerCase();
    
    const activity = {
      wallet_address: normalizedAddress,
      activity_type: activityType,
      timestamp: new Date().toISOString(),
      metadata: metadata,
      created_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('user_quest_activities')
      .insert([activity])
      .select()
      .single();

    if (error) {
      console.error('Error logging quest activity:', error);
      throw error;
    }

    return data;
  }

  /**
   * Check if a quest was completed on a specific date
   * 
   * @param {string} walletAddress - User wallet address
   * @param {string} activityType - Activity type
   * @param {Date|string} date - Date to check (default: today)
   * @returns {Promise<boolean>} True if quest was completed on the specified date
   */
  static async checkQuestStatus(walletAddress, activityType, date = null) {
    const normalizedAddress = walletAddress.toLowerCase();
    
    // Use provided date or default to today
    const checkDate = date ? new Date(date) : new Date();
    
    // Get start and end of the day (UTC)
    const startOfDay = new Date(checkDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    
    const endOfDay = new Date(checkDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const { data, error } = await supabase
      .from('user_quest_activities')
      .select('id')
      .eq('wallet_address', normalizedAddress)
      .eq('activity_type', activityType)
      .gte('timestamp', startOfDay.toISOString())
      .lte('timestamp', endOfDay.toISOString())
      .limit(1);

    if (error) {
      console.error('Error checking quest status:', error);
      throw error;
    }

    return data && data.length > 0;
  }

  /**
   * Get all activities for a user (optional helper method)
   * 
   * @param {string} walletAddress - User wallet address
   * @param {string} activityType - Optional activity type filter
   * @param {number} limit - Maximum number of records to return
   * @returns {Promise<Array>} Array of activity records
   */
  static async getUserActivities(walletAddress, activityType = null, limit = 100) {
    const normalizedAddress = walletAddress.toLowerCase();
    
    let query = supabase
      .from('user_quest_activities')
      .select('*')
      .eq('wallet_address', normalizedAddress)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (activityType) {
      query = query.eq('activity_type', activityType);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error getting user activities:', error);
      throw error;
    }

    return data || [];
  }

  /**
   * Check if a quest was ever completed (one-time quests)
   *
   * @param {string} walletAddress - User wallet address
   * @param {string} activityType - Activity type
   * @returns {Promise<boolean>} True if at least one activity exists
   */
  static async checkQuestEverCompleted(walletAddress, activityType) {
    const normalizedAddress = walletAddress.toLowerCase();

    const { data, error } = await supabase
      .from('user_quest_activities')
      .select('id')
      .eq('wallet_address', normalizedAddress)
      .eq('activity_type', activityType)
      .limit(1);

    if (error) {
      console.error('Error checking quest ever-completed:', error);
      throw error;
    }

    return data && data.length > 0;
  }
}
