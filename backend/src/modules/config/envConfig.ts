/**
 * Environment configuration loader and validator
 * Reads from .env and provides typed config
 */

import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file
// Try to load from backend directory first, then fallback to default
dotenv.config({ path: process.env.ENV_FILE_PATH || '.env' });

const configSchema = z.object({
  // Server
  server: z.object({
    port: z.string().transform(Number).default('3000'),
    nodeEnv: z.string().default('development'),
  }),

  // Dasha
  dasha: z.object({
    apiKey: z.string().min(1, 'DASHA_API_KEY is required'),
    appId: z.string().optional(),
    agentId: z.string().optional(),
  }),

  // Campaign settings
  campaign: z.object({
    concurrency: z.string().transform(Number).default('5'),
    batchSize: z.string().transform(Number).default('50'),
    batchDelayMs: z.string().transform(Number).default('1000'),
    maxRetries: z.string().transform(Number).default('5'),
    retryDelayMs: z.string().transform(Number).default('5000'),
    defaultPriority: z.string().transform(Number).default('1'),
    defaultDeadlineHours: z.string().transform(Number).default('24'),
  }),

  // Logging
  logging: z.object({
    level: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  }),

  // Security
  security: z.object({
    corsOrigin: z.string().default('http://localhost:3001'),
    rateLimitWindowMs: z.string().transform(Number).default('60000'),
    rateLimitMaxRequests: z.string().transform(Number).default('100'),
  }),

  // Database
  database: z.object({
    url: z.string().min(1, 'DATABASE_URL is required'),
  }),
});

// Map environment variables to config schema
function mapEnvToConfig() {
  return {
    server: {
      port: process.env.PORT,
      nodeEnv: process.env.NODE_ENV,
    },
    dasha: {
      apiKey: process.env.DASHA_API_KEY,
      appId: process.env.DASHA_APP_ID,
      agentId: process.env.DASHA_AGENT_ID,
    },
    campaign: {
      concurrency: process.env.CALL_CONCURRENCY,
      batchSize: process.env.CALL_BATCH_SIZE,
      batchDelayMs: process.env.CALL_BATCH_DELAY_MS,
      maxRetries: process.env.CALL_MAX_RETRIES,
      retryDelayMs: process.env.CALL_RETRY_DELAY_MS,
      defaultPriority: process.env.CALL_DEFAULT_PRIORITY,
      defaultDeadlineHours: process.env.CALL_DEFAULT_DEADLINE_HOURS,
    },
    logging: {
      level: process.env.LOG_LEVEL,
    },
    security: {
      corsOrigin: process.env.CORS_ORIGIN,
      rateLimitWindowMs: process.env.RATE_LIMIT_WINDOW_MS,
      rateLimitMaxRequests: process.env.RATE_LIMIT_MAX_REQUESTS,
    },
    database: {
      url: process.env.DATABASE_URL,
    },
  };
}

// Validate and export config
let config: z.infer<typeof configSchema>;

try {
  const envData = mapEnvToConfig();
  config = configSchema.parse(envData);
} catch (error) {
  if (error instanceof z.ZodError) {
    console.error('Configuration validation failed:');
    error.errors.forEach((err) => {
      console.error(`  - ${err.path.join('.')}: ${err.message}`);
    });
    throw new Error('Invalid configuration. Please check your .env file.');
  }
  throw error;
}

export { config };
export type AppConfig = z.infer<typeof configSchema>;

