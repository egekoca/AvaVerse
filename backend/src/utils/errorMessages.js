/**
 * Error Messages Utility
 * Provides user-friendly error messages for API responses
 * 
 * Maps technical errors to user-friendly messages while preserving
 * detailed error information in server logs.
 */

/**
 * Get user-friendly error message
 * @param {string} errorKey - Error key or technical message
 * @param {string} defaultMessage - Default message if key not found
 * @returns {string} User-friendly error message
 */
export function getUserFriendlyMessage(errorKey, defaultMessage = 'Something went wrong. Please try again later.') {
  const errorMessages = {
    // Authentication errors
    'Failed to generate nonce': 'Unable to start authentication. Please try again.',
    'Failed to get nonce': 'Unable to start authentication. Please try again.',
    'Invalid signature': 'Authentication failed. Please sign the message again.',
    'Signature verification failed': 'Authentication failed. Please sign the message again.',
    'Invalid or expired nonce': 'Your authentication session expired. Please try connecting again.',
    'Nonce is invalid, expired, or already used': 'Your authentication session expired. Please try connecting again.',
    'Authentication failed': 'Unable to sign in. Please check your wallet connection and try again.',
    'Session expired': 'Your session has expired. Please reconnect your wallet.',
    'Token has expired': 'Your session has expired. Please reconnect your wallet.',
    'Refresh token has expired': 'Your session has expired. Please reconnect your wallet.',
    'No refresh token provided': 'Your session has expired. Please reconnect your wallet.',
    'Invalid refresh token': 'Your session has expired. Please reconnect your wallet.',
    'Invalid token type': 'Your session is invalid. Please reconnect your wallet.',
    'Wallet address mismatch': 'Wallet address changed. Please reconnect your wallet.',
    
    // Profile errors
    'Profile not found': 'User profile not found.',
    'User profile not found': 'User profile not found.',
    'Database connection failed': 'Unable to connect to our servers. Please try again in a moment.',
    'Unable to connect to database': 'Unable to connect to our servers. Please try again in a moment.',
    'Failed to create or update profile': 'Unable to save your profile. Please try again.',
    
    // Quest errors
    'Unable to check quest status': 'Unable to check quest status. Please try again.',
    'Check Swap Quest Error': 'Unable to check quest status. Please try again.',
    'Check Domain Quest Error': 'Unable to check quest status. Please try again.',
    'Check NFT Quest Error': 'Unable to check quest status. Please try again.',
    'Check Game Quest Error': 'Unable to check quest status. Please try again.',
    'Log Activity Error': 'Unable to log quest activity. Please try again.',
    
    // General errors
    'Internal server error': 'Something went wrong. Please try again later.',
    'Internal Server Error': 'Something went wrong. Please try again later.',
    'Something went wrong': 'Something went wrong. Please try again later.',
    'Failed to verify signature': 'Authentication failed. Please try again.',
    'Failed to load your profile': 'Unable to load your profile. Please try again.',
    'Unable to load your profile': 'Unable to load your profile. Please try again.',
    'API Error': 'Unable to process your request. Please try again.',
    
    // Validation errors
    'Wallet address required': 'Wallet address is required.',
    'Invalid wallet address format': 'Invalid wallet address format.',
    'Missing required fields': 'Please provide all required information.',
    'Address, message, and signature are required': 'Please provide all required information.',
    'Invalid message format': 'Invalid authentication message format.',
    'Message must contain a nonce': 'Invalid authentication message format.',
    
    // Configuration errors
    'Configuration error': 'Server configuration error. Please contact support.',
    'RLS policy error': 'Server configuration error. Please contact support.',
    'Backend must use SUPABASE_SERVICE_ROLE_KEY': 'Server configuration error. Please contact support.',
  };

  // Try exact match first
  if (errorMessages[errorKey]) {
    return errorMessages[errorKey];
  }

  // Try case-insensitive match
  const lowerKey = errorKey.toLowerCase();
  for (const [key, message] of Object.entries(errorMessages)) {
    if (key.toLowerCase() === lowerKey) {
      return message;
    }
  }

  // Try partial match (contains)
  for (const [key, message] of Object.entries(errorMessages)) {
    if (lowerKey.includes(key.toLowerCase()) || key.toLowerCase().includes(lowerKey)) {
      return message;
    }
  }

  return defaultMessage;
}

/**
 * Format error response for API
 * @param {string} errorKey - Error key or technical message
 * @param {string} technicalMessage - Technical error message (for logging)
 * @param {number} statusCode - HTTP status code
 * @returns {Object} Formatted error response
 */
export function formatErrorResponse(errorKey, technicalMessage = null, statusCode = 500) {
  const userMessage = getUserFriendlyMessage(errorKey, technicalMessage);
  
  return {
    error: errorKey,
    message: userMessage,
    ...(process.env.NODE_ENV === 'development' && technicalMessage ? { details: technicalMessage } : {}),
  };
}

/**
 * Log error with context (server-side only)
 * @param {Error|string} error - Error object or message
 * @param {string} context - Context where error occurred
 */
export function logError(error, context = 'Unknown') {
  const errorMessage = error instanceof Error ? error.message : error;
  const errorStack = error instanceof Error ? error.stack : null;
  
  console.error(`[${context}] Error:`, errorMessage);
  if (errorStack && process.env.NODE_ENV === 'development') {
    console.error('Stack trace:', errorStack);
  }
}

export default {
  getUserFriendlyMessage,
  formatErrorResponse,
  logError,
};
