/**
 * Authentication Middleware
 * JWT token verification and wallet address validation
 */
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required. Please set it in your .env file.');
}

/**
 * Middleware to verify JWT token
 * Attaches user info to req.user if token is valid
 */
export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ 
      error: 'Unauthorized',
      message: 'No token provided. Please authenticate first.'
    });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ 
          error: 'Unauthorized',
          message: 'Token has expired. Please refresh your session.'
        });
      }
      return res.status(403).json({ 
        error: 'Forbidden',
        message: 'Invalid or malformed token'
      });
    }

    // Attach user info to request
    req.user = {
      walletAddress: decoded.walletAddress,
      userId: decoded.userId
    };
    
    next();
  });
};

/**
 * Middleware to verify wallet address matches token
 * Must be used after authenticateToken
 */
export const verifyWalletAddress = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ 
      error: 'Unauthorized',
      message: 'Authentication required'
    });
  }

  // Get address from params or body
  const address = req.params.address || req.body.address;
  
  if (address && address.toLowerCase() !== req.user.walletAddress.toLowerCase()) {
    return res.status(403).json({ 
      error: 'Forbidden',
      message: 'Wallet address does not match authenticated user'
    });
  }

  next();
};

/**
 * Optional authentication middleware
 * Attaches user info if token exists, but doesn't require it
 * Useful for public endpoints that can show different content for authenticated users
 */
export const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token) {
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (!err && decoded) {
        req.user = {
          walletAddress: decoded.walletAddress,
          userId: decoded.userId
        };
      }
      // Continue regardless of token validity
      next();
    });
  } else {
    next();
  }
};
