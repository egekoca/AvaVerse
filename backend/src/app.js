import './loadEnv.js';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { gameRoutes } from './routes/game.js';
import { voidrunRoutes } from './routes/voidrun.js';
import { coinflipRoutes } from './routes/coinflip.js';
import { defiRoutes } from './routes/defi.js';
import { profileRoutes } from './routes/profile.js';
import { questRoutes } from './routes/quest.js';
import { costumeRoutes } from './routes/costume.js';
import { authRoutes } from './routes/auth.js';
import { nftDeployRoutes } from './routes/nft-deploy.js';
import { somniaQuestRoutes } from './routes/somniaquests.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { globalLimiter, xpLimiter, profileLimiter, gameLimiter } from './middleware/rateLimiter.js';
import { formatErrorResponse, logError } from './utils/errorMessages.js';

const app = express();
const PORT = process.env.PORT || 4000;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false, // Allow external resources
}));

// CORS configuration - Allow all origins (backend doesn't need to know frontend URL)
app.use(cors({
  origin: true, // Allow all origins
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser (for refresh tokens)
app.use(cookieParser());

// Global rate limiting (exclude auth routes - they have their own limiters)
app.use('/api', (req, res, next) => {
  // Skip global limiter for auth routes
  if (req.path.startsWith('/auth')) {
    return next();
  }
  return globalLimiter(req, res, next);
});

// Routes with endpoint-specific rate limiting
app.use('/api/auth', authRoutes); // Auth routes have their own rate limiters
app.use('/api/game', gameLimiter, gameRoutes);
app.use('/api/game/voidrun', gameLimiter, voidrunRoutes);
app.use('/api/game/coinflip', gameLimiter, coinflipRoutes);
app.use('/api/defi', defiRoutes);
app.use('/api/profile', profileLimiter, profileRoutes);
app.use('/api/quest', questRoutes);
app.use('/api/somniaquests', somniaQuestRoutes);
app.use('/api/nft-deploy', nftDeployRoutes);
app.use('/api/costume', costumeRoutes);
app.use('/api/dashboard', gameLimiter, dashboardRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    version: '2.1.0'
  });
});

// Error handler
app.use((err, req, res, next) => {
  logError(err, 'Global Error Handler');
  
  // Don't expose stack traces in production
  const isDevelopment = process.env.NODE_ENV === 'development';
  
  res.status(err.status || 500).json(formatErrorResponse(
    'Internal Server Error',
    isDevelopment ? err.message : undefined,
    err.status || 500
  ));
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested resource was not found.'
  });
});

// Validate required environment variables before starting server
if (!process.env.JWT_SECRET) {
  console.error('ERROR: JWT_SECRET environment variable is required.');
  console.error('Please set JWT_SECRET in your .env file.');
  console.error('Generate a secure key: openssl rand -base64 32');
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║   SOMIVERSE BACKEND SERVER             ║
║   Port: ${PORT}                            ║
║   Status: ONLINE                       ║
╚════════════════════════════════════════╝
  `);
});

export default app;

