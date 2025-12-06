/**
 * User Repository
 * Handles database operations for users
 */

import { prisma } from '../modules/config/prisma';
import { User } from '@prisma/client';

// Re-export types from Prisma or define domain types if needed
export type UserRecord = User;

/**
 * Create a new user
 */
export async function createUser(user: Omit<User, 'id' | 'created_at'>): Promise<number> {
  const newUser = await prisma.user.create({
    data: {
      username: user.username,
      email: user.email,
      password_hash: user.password_hash,
    },
  });

  return newUser.id;
}

/**
 * Get user by username
 */
export async function getUserByUsername(username: string): Promise<UserRecord | null> {
  return prisma.user.findUnique({
    where: { username },
  });
}

/**
 * Get user by email
 */
export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  return prisma.user.findUnique({
    where: { email },
  });
}

/**
 * Get user by ID
 */
export async function getUserById(id: number): Promise<UserRecord | null> {
  return prisma.user.findUnique({
    where: { id },
  });
}
