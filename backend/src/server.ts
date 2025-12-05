/**
 * Main server entry point
 * Initializes Express server
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { logger } from './modules/config/logger';
import { initializeDatabase } from './database/db';
import apiRoutes from './routes/apiRoutes';

// Load environment variables
// Load from backend directory (where .env file is located)
dotenv.config({ path: process.env.ENV_FILE_PATH || '.env' });

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware - CORS configuration
const corsOptions = {
  origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    const allowedOrigins = process.env.CORS_ORIGIN 
      ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
      : ['http://localhost:3001', 'http://localhost:8080'];
    
    // Allow requests with no origin (like mobile apps, Postman, webhooks, etc.)
    if (!origin) {
      return callback(null, true);
    }
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      logger.warn(`CORS blocked origin: ${origin}. Allowed origins: ${allowedOrigins.join(', ')}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['Content-Length', 'X-Foo', 'X-Bar']
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Allow webhook endpoint to bypass CORS restrictions
app.use('/api/webhook', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Webhook routes (register FIRST, before other API routes, no authentication required)
// This ensures webhooks from Dasha are not blocked by authentication middleware
import webhookRoutes from './routes/webhookRoutes';
app.use('/api/webhook', webhookRoutes);

// API routes (with authentication)
import authRoutes from './routes/authRoutes';
import campaignRoutes from './routes/campaignRoutes';
import agentRoutes from './routes/agentRoutes';
app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);
app.use('/api', campaignRoutes);
app.use('/api', agentRoutes);

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Start server
async function startServer() {
  try {
    // Initialize PostgreSQL database
    logger.info('Initializing PostgreSQL database...');
    await initializeDatabase();
    // logger.info('PostgreSQL database initialized successfully');

    // Start Express server
    app.listen(PORT, () => {
      logger.info(`Server running on http://localhost:${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

