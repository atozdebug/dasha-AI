/**
 * PostgreSQL Database Setup and Connection
 */

import { Pool, PoolClient } from 'pg';
import { logger } from '../modules/config/logger';

let pool: Pool | null = null;

/**
 * Initialize PostgreSQL database connection pool
 */
export async function initializeDatabase(): Promise<void> {
  try {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL environment variable is required');
    }

    // Create connection pool
    pool = new Pool({
      connectionString: databaseUrl,
      ssl: {
        rejectUnauthorized: false, // For Neon and other cloud providers
      },
      max: 20, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    // Test connection
    const client = await pool.connect();
    try {
      await client.query('SELECT NOW()');
      logger.info('PostgreSQL database connection established');
    } finally {
      client.release();
    }

    // Create tables
    await createTables();

    logger.info('PostgreSQL database initialized successfully');
  } catch (error: any) {
    logger.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Create database tables
 */
async function createTables(): Promise<void> {
  if (!pool) throw new Error('Database pool not initialized');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Campaigns table
    await client.query(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        dasha_agent_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending','running','completed','failed')),
        total_contacts INTEGER DEFAULT 0,
        completed_calls INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Campaign contacts table
    await client.query(`
      CREATE TABLE IF NOT EXISTS campaign_contacts (
        id SERIAL PRIMARY KEY,
        campaign_id INTEGER NOT NULL,
        name TEXT,
        phone TEXT NOT NULL,
        metadata TEXT,
        call_status TEXT DEFAULT 'pending' CHECK(call_status IN ('pending','in_progress','completed','failed')),
        retry_count INTEGER DEFAULT 0,
        last_attempt_at TIMESTAMP,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
      )
    `);

    // Campaign call logs table
    await client.query(`
      CREATE TABLE IF NOT EXISTS campaign_call_logs (
        id SERIAL PRIMARY KEY,
        campaign_id INTEGER NOT NULL,
        contact_id INTEGER NOT NULL,
        call_id TEXT,
        status TEXT CHECK(status IN ('initiated','connected','failed')) NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        duration_seconds INTEGER DEFAULT 0,
        error_message TEXT,
        inspector_url TEXT,
        recording_url TEXT,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
        FOREIGN KEY (contact_id) REFERENCES campaign_contacts(id) ON DELETE CASCADE
      )
    `);

    // Add call_id column if it doesn't exist (migration for existing tables)
    await client.query(`
      DO $$ 
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'campaign_call_logs' AND column_name = 'call_id'
        ) THEN
          ALTER TABLE campaign_call_logs ADD COLUMN call_id TEXT;
        END IF;
      END $$;
    `);

    // Add inspector_url and recording_url columns if they don't exist
    await client.query(`
      DO $$ 
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'campaign_call_logs' AND column_name = 'inspector_url'
        ) THEN
          ALTER TABLE campaign_call_logs ADD COLUMN inspector_url TEXT;
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'campaign_call_logs' AND column_name = 'recording_url'
        ) THEN
          ALTER TABLE campaign_call_logs ADD COLUMN recording_url TEXT;
        END IF;
      END $$;
    `);

    // Create indexes for better query performance
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
      CREATE INDEX IF NOT EXISTS idx_campaigns_created_at ON campaigns(created_at);
      CREATE INDEX IF NOT EXISTS idx_campaign_contacts_campaign_id ON campaign_contacts(campaign_id);
      CREATE INDEX IF NOT EXISTS idx_campaign_contacts_phone ON campaign_contacts(phone);
      CREATE INDEX IF NOT EXISTS idx_campaign_contacts_call_status ON campaign_contacts(call_status);
      CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_campaign_id ON campaign_call_logs(campaign_id);
      CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_contact_id ON campaign_call_logs(contact_id);
      CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_call_id ON campaign_call_logs(call_id);
      CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_timestamp ON campaign_call_logs(timestamp);
    `);

    await client.query('COMMIT');
    logger.info('Database tables created successfully');
  } catch (error: any) {
    await client.query('ROLLBACK');
    logger.error('Failed to create tables:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get database pool instance
 */
export function getDatabase(): Pool {
  if (!pool) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return pool;
}

/**
 * Get a client from the pool (for transactions)
 */
export async function getClient(): Promise<PoolClient> {
  if (!pool) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return pool.connect();
}

/**
 * Close database connection pool
 */
export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('Database connection pool closed');
  }
}
