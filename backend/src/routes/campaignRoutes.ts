/**
 * Campaign Routes
 * Get campaign history and statistics
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import {
  getAllCampaigns,
  getCampaign,
  getCallLogsForCampaign,
  getCampaignContacts,
  getCampaignDetails,
  getCallStatistics,
} from '../database/callLogRepository';
import { logger } from '../modules/config/logger';

const router = Router();

// All campaign routes require authentication
router.use(authenticate);

/**
 * GET /api/campaigns
 * Get all campaigns
 */
router.get('/campaigns', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const campaigns = await getAllCampaigns(limit);
    res.json({ campaigns });
  } catch (error: any) {
    logger.error('Error getting campaigns:', error);
    res.status(500).json({ error: 'Failed to get campaigns' });
  }
});

/**
 * GET /api/campaigns/:campaignId
 * Get campaign details with contacts and logs
 */
router.get('/campaigns/:campaignId', async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    
    if (isNaN(campaignId)) {
      return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    const details = await getCampaignDetails(campaignId);

    if (!details.campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    res.json(details);
  } catch (error: any) {
    logger.error('Error getting campaign:', error);
    res.status(500).json({ error: 'Failed to get campaign' });
  }
});

/**
 * GET /api/campaigns/:campaignId/contacts
 * Get contacts for a campaign
 */
router.get('/campaigns/:campaignId/contacts', async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    
    if (isNaN(campaignId)) {
      return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    const contacts = await getCampaignContacts(campaignId);
    res.json({ contacts });
  } catch (error: any) {
    logger.error('Error getting contacts:', error);
    res.status(500).json({ error: 'Failed to get contacts' });
  }
});

/**
 * GET /api/campaigns/:campaignId/logs
 * Get call logs for a campaign
 */
router.get('/campaigns/:campaignId/logs', async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    const limit = parseInt(req.query.limit as string) || 100;
    
    if (isNaN(campaignId)) {
      return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    const callLogs = await getCallLogsForCampaign(campaignId, limit);
    res.json({ callLogs });
  } catch (error: any) {
    logger.error('Error getting call logs:', error);
    res.status(500).json({ error: 'Failed to get call logs' });
  }
});

/**
 * GET /api/statistics
 * Get call statistics
 */
router.get('/statistics', async (req: Request, res: Response) => {
  try {
    const stats = await getCallStatistics();
    res.json(stats);
  } catch (error: any) {
    logger.error('Error getting statistics:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

export default router;
