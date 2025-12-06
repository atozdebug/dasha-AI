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
    logger.error('Error fetching agents in route:', error);
    
    // Return appropriate status code based on error type
    const statusCode = error.message?.includes('Invalid Dasha API key') ? 401
      : error.message?.includes('Access denied') ? 403
      : error.message?.includes('Cannot connect') ? 503
      : 500;
    
    res.status(statusCode).json({
      error: 'Failed to fetch agents',
      message: error.message || 'Unknown error occurred',
    });
  }
});

export default router;

