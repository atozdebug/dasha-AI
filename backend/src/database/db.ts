/**
 * SQLite Database Setup and Connection
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { logger } from '../modules/config/logger';

let db: Database.Database | null = null;

/**
 * Initialize SQLite database
 */
export function initializeDatabase(): void {
  try {
    // Ensure data directory exists
    const dbPath = process.env.DB_PATH || './data/call_logs.db';
    const dbDirPath = path.dirname(dbPath);

    if (!fs.existsSync(dbDirPath)) {
      fs.mkdirSync(dbDirPath, { recursive: true });
    }

    // Connect to database
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL'); // Enable Write-Ahead Logging for better concurrency

    // Create tables
    createTables();

    logger.info(`SQLite database initialized at: ${dbPath}`);
  } catch (error: any) {
    logger.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Create database tables
 */
function createTables(): void {
  if (!db) throw new Error('Database not initialized');

  // Check if old schema exists and migrate
  migrateOldSchema();

  // Campaigns table
  db.exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      dasha_agent_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','running','completed','failed')),
      total_contacts INTEGER DEFAULT 0,
      completed_calls INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Campaign contacts table
  db.exec(`
    CREATE TABLE IF NOT EXISTS campaign_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      name TEXT,
      phone TEXT NOT NULL,
      metadata TEXT,
      call_status TEXT DEFAULT 'pending' CHECK(call_status IN ('pending','in_progress','completed','failed')),
      retry_count INTEGER DEFAULT 0,
      last_attempt_at DATETIME,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
    )
  `);

  // Campaign call logs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS campaign_call_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      contact_id INTEGER NOT NULL,
      status TEXT CHECK(status IN ('initiated','connected','failed')) NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      duration_seconds INTEGER DEFAULT 0,
      error_message TEXT,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
      FOREIGN KEY (contact_id) REFERENCES campaign_contacts(id) ON DELETE CASCADE
    )
  `);

  // Create indexes for better query performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
    CREATE INDEX IF NOT EXISTS idx_campaigns_created_at ON campaigns(created_at);
    CREATE INDEX IF NOT EXISTS idx_campaign_contacts_campaign_id ON campaign_contacts(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_campaign_contacts_phone ON campaign_contacts(phone);
    CREATE INDEX IF NOT EXISTS idx_campaign_contacts_call_status ON campaign_contacts(call_status);
    CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_campaign_id ON campaign_call_logs(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_contact_id ON campaign_call_logs(contact_id);
    CREATE INDEX IF NOT EXISTS idx_campaign_call_logs_timestamp ON campaign_call_logs(timestamp);
  `);

  logger.info('Database tables created successfully');
}

/**
 * Migrate old schema to new schema
 */
function migrateOldSchema(): void {
  if (!db) throw new Error('Database not initialized');

  try {
    // Check if campaigns table exists
    const tableExists = db.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name='campaigns'
    `).get();

    if (!tableExists) {
      // Table doesn't exist, nothing to migrate
      return;
    }

    // Check table structure
    const tableInfo = db.prepare("PRAGMA table_info(campaigns)").all() as Array<{ name: string; type: string }>;
    const hasNameColumn = tableInfo.some((col) => col.name === 'name');
    const hasDashaAgentIdColumn = tableInfo.some((col) => col.name === 'dasha_agent_id');

    // If table doesn't have required columns, drop and recreate
    if (!hasNameColumn || !hasDashaAgentIdColumn) {
      logger.info('Campaigns table has old schema. Recreating with new schema...');

      // Drop dependent tables first (they will be recreated)
      db.exec('DROP TABLE IF EXISTS campaign_call_logs');
      db.exec('DROP TABLE IF EXISTS campaign_contacts');
      db.exec('DROP TABLE IF EXISTS call_logs');
      db.exec('DROP TABLE IF EXISTS campaigns');

      logger.info('Old campaigns table dropped. New table will be created.');
    }

    // Check if old call_logs table exists and needs migration
    const callLogsTableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='call_logs'").get();
    if (callLogsTableExists) {
      logger.info('Dropping old call_logs table...');
      db.exec('DROP TABLE IF EXISTS call_logs');
    }
  } catch (error: any) {
    // If migration fails, log error but continue
    logger.warn('Migration check failed:', error.message);
    // Try to drop tables anyway
    try {
      db.exec('DROP TABLE IF EXISTS campaign_call_logs');
      db.exec('DROP TABLE IF EXISTS campaign_contacts');
      db.exec('DROP TABLE IF EXISTS call_logs');
      db.exec('DROP TABLE IF EXISTS campaigns');
    } catch (dropError) {
      // Ignore drop errors
    }
  }
}

/**
 * Get database instance
 */
export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

/**
 * Close database connection
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

