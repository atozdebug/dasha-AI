/**
 * User Repository
 * Handles database operations for users
 */

import { getDatabase } from './db';

export interface UserRecord {
  id?: number;
  username: string;
  email: string;
  password_hash: string;
  created_at?: string;
}

/**
 * Create a new user
 */
export async function createUser(user: UserRecord): Promise<number> {
  const db = getDatabase();
  const result = await db.query(
    `INSERT INTO users (username, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [user.username, user.email, user.password_hash]
  );

  return result.rows[0].id;
}

/**
 * Get user by username
 */
export async function getUserByUsername(username: string): Promise<UserRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM users WHERE username = $1`,
    [username]
  );

  return result.rows[0] as UserRecord | null || null;
}

/**
 * Get user by email
 */
export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM users WHERE email = $1`,
    [email]
  );

  return result.rows[0] as UserRecord | null || null;
}

/**
 * Get user by ID
 */
export async function getUserById(id: number): Promise<UserRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT id, username, email, created_at FROM users WHERE id = $1`,
    [id]
  );

  return result.rows[0] as UserRecord | null || null;
}

