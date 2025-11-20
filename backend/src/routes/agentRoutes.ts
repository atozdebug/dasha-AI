/**
 * Agent Routes
 * Fetch agents from Dasha API
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import { fetchAgents } from '../modules/dasha/agentService';
import { logger } from '../modules/config/logger';

const router = Router();

// All agent routes require authentication
router.use(authenticate);

/**
 * GET /api/agents
 * Get all agents from Dasha
 */
router.get('/agents', async (req: Request, res: Response) => {
  try {
    const agents = await fetchAgents();
    res.json({ agents });
  } catch (error: any) {
    logger.error('Error fetching agents:', error);
    res.status(500).json({
      error: 'Failed to fetch agents',
      message: error.message,
    });
  }
});

export default router;

