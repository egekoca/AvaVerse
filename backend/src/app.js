import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { gameRoutes } from './routes/game.js';
import { defiRoutes } from './routes/defi.js';
import { profileRoutes } from './routes/profile.js';
import { questRoutes } from './routes/quest.js';
import { authRoutes } from './routes/auth.js';
import { globalLimiter, xpLimiter, profileLimiter, gameLimiter } from './middleware/rateLimiter.js';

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
app.use('/api/defi', defiRoutes);
app.use('/api/profile', profileLimiter, profileRoutes);
app.use('/api/quest', questRoutes);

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
  console.error(err.stack);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.path} not found`
  });
});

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

