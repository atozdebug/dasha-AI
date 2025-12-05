#!/usr/bin/env node

/**
 * Create User Script
 * Creates a new user in the database directly
 * 
 * Usage:
 *   node scripts/create-user.js <username> <password> [email]
 * 
 * Example:
 *   node scripts/create-user.js admin mypassword123 admin@example.com
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');

// Load .env file from backend directory
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  require('dotenv').config({ path: envPath });
} else {
  // Fallback to default location
  require('dotenv').config();
}

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('Error: DATABASE_URL environment variable is not set');
  console.error('Please set DATABASE_URL in your .env file');
  console.error(`Looking for .env at: ${envPath}`);
  process.exit(1);
}

// Ensure DATABASE_URL uses localhost (TCP/IP) instead of socket
let dbUrl = DATABASE_URL;
if (dbUrl.includes('@localhost') || dbUrl.includes('@127.0.0.1')) {
  // Already using TCP/IP, good
} else if (dbUrl.includes('@/')) {
  // Socket connection, convert to localhost
  dbUrl = dbUrl.replace('@/', '@localhost:5432/');
}

async function createUser(username, password, email = null) {
  // Ensure DATABASE_URL uses localhost (TCP/IP) instead of socket
  let dbUrl = DATABASE_URL;
  if (dbUrl.includes('@localhost') || dbUrl.includes('@127.0.0.1')) {
    // Already using TCP/IP, good
  } else if (dbUrl.includes('@/')) {
    // Socket connection, convert to localhost
    dbUrl = dbUrl.replace('@/', '@localhost:5432/');
  }
  
  const pool = new Pool({
    connectionString: dbUrl,
    ssl: dbUrl.includes('sslmode=require') ? {
      rejectUnauthorized: false,
    } : false,
  });

  try {
    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE username = $1',
      [username]
    );

    if (existingUser.rows.length > 0) {
      console.error(`Error: Username "${username}" already exists`);
      process.exit(1);
    }

    // Generate email if not provided (use username@localhost)
    if (!email) {
      email = `${username}@localhost`;
      console.log(`Note: Email not provided, using: ${email}`);
    }

    // Check email if provided
    const existingEmail = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingEmail.rows.length > 0) {
      console.error(`Error: Email "${email}" already exists`);
      process.exit(1);
    }

    // Hash password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user
    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, created_at`,
      [username, email, passwordHash]
    );

    const user = result.rows[0];
    console.log('');
    console.log('✅ User created successfully!');
    console.log(`   ID: ${user.id}`);
    console.log(`   Username: ${user.username}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Created: ${user.created_at}`);
    console.log('');

  } catch (error) {
    console.error('Error creating user:', error.message);
    if (error.message.includes('password authentication failed')) {
      console.error('');
      console.error('Password authentication failed. Possible issues:');
      console.error('1. Check if DATABASE_URL password in .env is correct');
      console.error('2. Verify password: sudo cat /tmp/dasha_voip_db_password.txt');
      console.error('3. Test connection: PGPASSWORD=your_password psql -U dasha_voip -d dasha_voip -h localhost');
      console.error('');
    }
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.length < 2) {
  console.error('Usage: node scripts/create-user.js <username> <password> [email]');
  console.error('');
  console.error('Example:');
  console.error('  node scripts/create-user.js admin mypassword123');
  console.error('  node scripts/create-user.js admin mypassword123 admin@example.com');
  process.exit(1);
}

const [username, password, email] = args;

if (!username || !password) {
  console.error('Error: Username and password are required');
  process.exit(1);
}

if (password.length < 6) {
  console.error('Error: Password must be at least 6 characters long');
  process.exit(1);
}

createUser(username, password, email || null)
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

