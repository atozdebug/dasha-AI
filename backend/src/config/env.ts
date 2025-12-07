import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config({ path: process.env.ENV_FILE_PATH || path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('3000').transform(Number),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  DASHA_API_KEY: z.string().min(1, 'DASHA_API_KEY is required'),
  CORS_ORIGIN: z.string().optional(),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly']).default('info'),
  REDIS_URL: z.string().optional().default('redis://localhost:6379'),
});

// Validate and export the config
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid environment variables:', JSON.stringify(parsedEnv.error.format(), null, 2));
  process.exit(1);
}

export const config = {
  env: parsedEnv.data.NODE_ENV,
  port: parsedEnv.data.PORT,
  db: {
    url: parsedEnv.data.DATABASE_URL,
  },
  jwt: {
    secret: parsedEnv.data.JWT_SECRET,
    expiresIn: parsedEnv.data.JWT_EXPIRES_IN,
  },
  dasha: {
    apiKey: parsedEnv.data.DASHA_API_KEY,
  },
  cors: {
    origin: parsedEnv.data.CORS_ORIGIN ? parsedEnv.data.CORS_ORIGIN.split(',').map(o => o.trim()) : [],
  },
  redis: {
    url: parsedEnv.data.REDIS_URL,
  },
  campaign: {
    maxRetries: 5,
    batchSize: 50,
    batchDelayMs: 1000,
    retryDelayMs: 5000,
    defaultDeadlineHours: 24,
  },
  logging: {
    level: parsedEnv.data.LOG_LEVEL,
  },
};

