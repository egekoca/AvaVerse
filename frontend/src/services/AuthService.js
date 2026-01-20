/**
 * AuthService
 * Manages Web3 authentication flow using SIWE (Sign-In With Ethereum)
 * 
 * @class AuthServiceClass
 * @description Service for handling authentication: nonce generation,
 * message signing, signature verification, and token management.
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const LS_TOKEN_KEY = 'auth_token';
const LS_USER_KEY = 'auth_user';

class AuthServiceClass {
  constructor() {
    this.token = null;
    this.user = null;

    // Restore token from localStorage (requested behavior)
    const storedToken = localStorage.getItem(LS_TOKEN_KEY);
    if (storedToken && !this.isTokenExpired(storedToken)) {
      this.token = storedToken;
    } else if (storedToken) {
      localStorage.removeItem(LS_TOKEN_KEY);
    }

    // Restore cached user (UI only)
    const storedUser = localStorage.getItem(LS_USER_KEY);
    if (storedUser) {
      try {
        this.user = JSON.parse(storedUser);
      } catch {
        localStorage.removeItem(LS_USER_KEY);
      }
    }
  }

  decodeJwt(token) {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const payload = parts[1];
      const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  isTokenExpired(token) {
    const payload = this.decodeJwt(token);
    if (!payload?.exp) return true;
    const nowSec = Math.floor(Date.now() / 1000);
    return payload.exp <= nowSec;
  }

  /**
   * True if we have a non-expired token and (if provided) it matches walletAddress claim/user cache.
   */
  hasValidSessionForAddress(walletAddress) {
    // First check localStorage directly (before getToken which might clear expired tokens)
    const storedToken = localStorage.getItem(LS_TOKEN_KEY);
    if (!storedToken) return false;
    
    // Check if token is expired
    if (this.isTokenExpired(storedToken)) {
      // Token expired - remove it
      localStorage.removeItem(LS_TOKEN_KEY);
      this.token = null;
      return false;
    }

    // Token is valid, now check address match
    const payload = this.decodeJwt(storedToken);
    if (!payload) return false;
    
    const tokenAddr = payload?.walletAddress?.toLowerCase?.();
    if (!walletAddress) return true; // No address provided, just check token validity
    
    // Check if token address matches
    if (tokenAddr && tokenAddr === walletAddress.toLowerCase()) {
      // Update in-memory token
      this.token = storedToken;
      return true;
    }

    // Fallback: check user cache
    const user = this.getUser();
    if (user?.wallet_address?.toLowerCase?.() === walletAddress.toLowerCase()) {
      // Update in-memory token
      this.token = storedToken;
      return true;
    }
    
    return false;
  }

  /**
   * Get nonce from backend
   * @param {string} walletAddress - Wallet address
   * @returns {Promise<{message: string, nonce: string}>}
   */
  async getNonce(walletAddress) {
    try {
      // SECURITY: Send wallet address in POST body, not URL
      // This prevents wallet addresses from appearing in server logs, browser history, and referrer headers
      const response = await fetch(`${API_URL}/auth/nonce`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ address: walletAddress })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Unable to start authentication. Please try again.' }));
        throw new Error(error.message || 'Unable to start authentication. Please try again.');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting nonce:', error);
      throw error;
    }
  }

  /**
   * Sign message with wallet
   * @param {string} message - Message to sign
   * @returns {Promise<string>} Signature
   */
  async signMessage(message) {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('MetaMask is not installed');
    }

    try {
      const accounts = await window.ethereum.request({ 
        method: 'eth_accounts' 
      });

      if (accounts.length === 0) {
        throw new Error('No wallet connected');
      }

      const signature = await window.ethereum.request({
        method: 'personal_sign',
        params: [message, accounts[0]]
      });

      return signature;
    } catch (error) {
      if (error.code === 4001) {
        throw new Error('User rejected signing');
      }
      console.error('Error signing message:', error);
      throw error;
    }
  }

  /**
   * Get current account from MetaMask
   * @returns {Promise<string>} Wallet address
   */
  async getCurrentAccount() {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('MetaMask is not installed');
    }

    const accounts = await window.ethereum.request({ 
      method: 'eth_accounts' 
    });

    if (accounts.length === 0) {
      throw new Error('No wallet connected');
    }

    return accounts[0];
  }

  /**
   * Authenticate wallet (full flow)
   * @param {string} walletAddress - Wallet address
   * @returns {Promise<{token: string, user: object}>}
   */
  async authenticate(walletAddress) {
    try {
      // Step 1: Get nonce/message from backend
      const { message, nonce } = await this.getNonce(walletAddress);
      
      // Step 2: Sign message with wallet
      const signature = await this.signMessage(message);
      
      // Step 3: Verify signature and get token
      const response = await fetch(`${API_URL}/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include', // Important for cookies (refresh token)
        body: JSON.stringify({
          address: walletAddress,
          message,
          signature
        })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Unable to sign in. Please check your wallet connection and try again.' }));
        throw new Error(error.message || 'Unable to sign in. Please check your wallet connection and try again.');
      }

      const data = await response.json();
      
      // Step 4: Store token and user info
      this.token = data.token;
      this.user = data.user;
      if (data.token) {
        localStorage.setItem(LS_TOKEN_KEY, data.token);
      }
      
      // Store user info in localStorage for session restore (UI cache)
      if (data.user) {
        localStorage.setItem(LS_USER_KEY, JSON.stringify(data.user));
      }

      return data;
    } catch (error) {
      console.error('Authentication error:', error);
      throw error;
    }
  }

  /**
   * Refresh access token using refresh token cookie
   * @param {string} walletAddress - Current wallet address for validation
   * @returns {Promise<{token: string, walletAddress: string}|null>} New access token and address or null if refresh failed
   */
  async refreshAccessToken(walletAddress = null) {
    try {
      const headers = {
        'Content-Type': 'application/json'
      };
      
      // Include wallet address in request for validation
      if (walletAddress) {
        headers['X-Wallet-Address'] = walletAddress;
      }
      
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers,
        credentials: 'include' // Important for cookies
      });

      if (!response.ok) {
        // Refresh token expired or invalid
        return null;
      }

      const data = await response.json();
      this.token = data.token;
      if (data.token) {
        localStorage.setItem(LS_TOKEN_KEY, data.token);
      }

      return {
        token: data.token,
        walletAddress: data.walletAddress
      };
    } catch (error) {
      console.error('Token refresh error:', error);
      // Don't logout here - let caller decide
      return null;
    }
  }

  /**
   * Get stored access token
   * @returns {string|null} Access token
   */
  getToken() {
    // Lazy restore if needed
    if (!this.token) {
      const storedToken = localStorage.getItem(LS_TOKEN_KEY);
      if (storedToken && !this.isTokenExpired(storedToken)) {
        this.token = storedToken;
      } else if (storedToken) {
        localStorage.removeItem(LS_TOKEN_KEY);
      }
    }
    // If expired, clear
    if (this.token && this.isTokenExpired(this.token)) {
      this.token = null;
      localStorage.removeItem(LS_TOKEN_KEY);
    }
    return this.token;
  }

  /**
   * Check if user is authenticated
   * @returns {boolean}
   */
  isAuthenticated() {
    return !!this.getToken();
  }

  /**
   * Try to restore session using refresh token
   * @param {string} walletAddress - Current wallet address for validation
   * @returns {Promise<boolean>} True if session restored, false otherwise
   */
  async tryRestoreSession(walletAddress = null) {
    try {
      // First: localStorage token path (no network, no sign)
      if (walletAddress && this.hasValidSessionForAddress(walletAddress)) {
        return true;
      }

      // Try to refresh access token using refresh token cookie
      const result = await this.refreshAccessToken(walletAddress);
      if (result && result.token) {
        // SECURITY: Verify wallet address matches
        if (walletAddress && result.walletAddress) {
          if (result.walletAddress.toLowerCase() !== walletAddress.toLowerCase()) {
            // Address mismatch - invalidate session
            console.warn('Wallet address mismatch during session restore');
            await this.logout();
            return false;
          }
        }
        
        // Restore user from localStorage if available (cache only)
        const storedUser = localStorage.getItem(LS_USER_KEY);
        if (storedUser) {
          try {
            this.user = JSON.parse(storedUser);
            // Verify stored user address matches
            if (walletAddress && this.user.wallet_address) {
              if (this.user.wallet_address.toLowerCase() !== walletAddress.toLowerCase()) {
                // Address mismatch - clear cache
                localStorage.removeItem(LS_USER_KEY);
                this.user = null;
              }
            }
          } catch (e) {
            console.warn('Failed to parse stored user:', e);
            localStorage.removeItem(LS_USER_KEY);
          }
        }
        return true;
      }
    } catch (error) {
      // Refresh failed, session expired
      console.log('Session restore failed:', error);
    }
    return false;
  }

  /**
   * Logout - clear tokens and user info
   */
  async logout() {
    try {
      // Call backend logout endpoint to clear refresh token cookie
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
    } catch (error) {
      console.error('Logout error:', error);
      // Continue with local cleanup even if backend call fails
    } finally {
      // Clear local state
      this.token = null;
      this.user = null;
      localStorage.removeItem(LS_TOKEN_KEY);
      localStorage.removeItem(LS_USER_KEY);
    }
  }

  /**
   * Get authenticated user
   * @returns {object|null} User object
   */
  getUser() {
    if (!this.user) {
      // Try to get from localStorage if available
      const stored = localStorage.getItem(LS_USER_KEY);
      if (stored) {
        try {
          this.user = JSON.parse(stored);
        } catch (e) {
          // Invalid stored data
        }
      }
    }
    return this.user;
  }

  /**
   * Set user (used after authentication)
   * @param {object} user - User object
   */
  setUser(user) {
    this.user = user;
  }

  /**
   * Set token (used after authentication or refresh)
   * @param {string} token - Access token
   */
  setToken(token) {
    this.token = token;
  }
}

// Singleton instance
export const AuthService = new AuthServiceClass();
export default AuthService;
