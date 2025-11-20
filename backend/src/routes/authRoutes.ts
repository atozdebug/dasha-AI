/**
 * Authentication Routes
 * Login and registration endpoints
 */

import { Router, Request, Response } from 'express';
import { hashPassword, comparePassword, generateToken } from '../modules/auth/authService';
import { createUser, getUserByUsername, getUserByEmail } from '../database/userRepository';
import { logger } from '../modules/config/logger';

const router = Router();

/**
 * POST /api/auth/register
 * Register a new user
 */
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { username, email, password } = req.body;

    // Validation
    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Username, email, and password are required',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters',
      });
    }

    // Check if user already exists
    const existingUser = await getUserByUsername(username);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'Username already exists',
      });
    }

    const existingEmail = await getUserByEmail(email);
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        error: 'Email already exists',
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const userId = await createUser({
      username,
      email,
      password_hash: passwordHash,
    });

    // Generate token
    const token = generateToken({
      userId,
      username,
    });

    logger.info(`User registered: ${username}`);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: userId,
        username,
        email,
      },
    });
  } catch (error: any) {
    logger.error('Error in register:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to register user',
    });
  }
});

/**
 * POST /api/auth/login
 * Login user
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    // Validation
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: 'Username and password are required',
      });
    }

    // Get user
    const user = await getUserByUsername(username);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
    }

    // Verify password
    const isValid = await comparePassword(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
    }

    // Generate token
    const token = generateToken({
      userId: user.id!,
      username: user.username,
    });

    logger.info(`User logged in: ${username}`);

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
    });
  } catch (error: any) {
    logger.error('Error in login:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to login',
    });
  }
});

export default router;

