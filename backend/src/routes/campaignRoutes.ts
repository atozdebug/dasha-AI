/**
 * Campaign Routes
 * Get campaign history and statistics
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import { validateRequest } from '../middleware/validateRequest';
import {
  campaignIdSchema,
  campaignLogsSchema,
} from '../schemas/campaignSchemas';
import {
  getAllCampaigns,
  getCampaign,
  getCallLogsForCampaign,
  getCampaignContacts,
  getCampaignDetails,
  getCallStatistics,
  getBatchesForCampaign,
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
router.get('/campaigns/:campaignId', validateRequest(campaignIdSchema), async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    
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
router.get('/campaigns/:campaignId/contacts', validateRequest(campaignIdSchema), async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    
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
router.get('/campaigns/:campaignId/logs', validateRequest(campaignLogsSchema), async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    const limit = parseInt(req.query.limit as string) || 100;
    
    const callLogs = await getCallLogsForCampaign(campaignId, limit);
    res.json({ callLogs });
  } catch (error: any) {
    logger.error('Error getting call logs:', error);
    res.status(500).json({ error: 'Failed to get call logs' });
  }
});

/**
 * GET /api/campaigns/:campaignId/batches
 * Get batches for a campaign
 */
router.get('/campaigns/:campaignId/batches', validateRequest(campaignIdSchema), async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    
    const batches = await getBatchesForCampaign(campaignId);
    res.json({ batches });
  } catch (error: any) {
    logger.error('Error getting batches:', error);
    res.status(500).json({ error: 'Failed to get batches' });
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

/**
 * GET /api/campaigns/:campaignId/export
 * Export campaign analytics as CSV
 */
router.get('/campaigns/:campaignId/export', validateRequest(campaignIdSchema), async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);
    const format = (req.query.format as string) || 'csv'; // csv or json
    
    const details = await getCampaignDetails(campaignId);
    
    if (!details.campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    // Check if campaign is completed
    if (details.campaign.status !== 'completed') {
      return res.status(400).json({ error: 'Campaign export is only available for completed campaigns' });
    }

    // Get all call logs with contact and batch info
    const callLogs = await getCallLogsForCampaign(campaignId, 10000); // Large limit for export
    
    if (format === 'json') {
      // JSON export
      const exportData = {
        campaign: {
          id: details.campaign.id,
          name: details.campaign.name,
          agent_id: details.campaign.dasha_agent_id,
          status: details.campaign.status,
          total_contacts: details.campaign.total_contacts,
          completed_calls: details.campaign.completed_calls,
          created_at: details.campaign.created_at,
        },
        callLogs: callLogs.map(log => ({
          call_id: log.call_id,
          started_at: log.started_at,
          finished_at: log.finished_at,
          duration_seconds: log.duration_seconds,
          phone: log.contact?.phone || '',
          batch_number: log.contact?.batch?.batch_number || null,
          status: log.status,
          error_message: log.error_message,
          inspector_url: log.inspector_url,
          recording_url: log.recording_url,
          transcript: log.transcript,
          transcript_available: log.transcript_available,
        })),
      };
      
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="campaign-${campaignId}-analytics.json"`);
      res.json(exportData);
    } else {
      // CSV export
      const csvRows: string[] = [];
      
      // CSV Header
      csvRows.push([
        'Call ID',
        'Started At',
        'Finished At',
        'Duration (seconds)',
        'Phone Number',
        'Batch Number',
        'Status',
        'Error Message',
        'Inspector URL',
        'Recording URL',
        'Transcript Available',
        'Transcript',
      ].map(field => `"${field}"`).join(','));
      
      // CSV Data Rows
      for (const log of callLogs) {
        const row = [
          log.call_id || '',
          log.started_at ? new Date(log.started_at).toISOString() : '',
          log.finished_at ? new Date(log.finished_at).toISOString() : '',
          log.duration_seconds.toString(),
          log.contact?.phone || '',
          log.contact?.batch?.batch_number?.toString() || '',
          log.status,
          log.error_message || '',
          log.inspector_url || '',
          log.recording_url || '',
          log.transcript_available ? 'Yes' : 'No',
          (log.transcript || '').replace(/"/g, '""'), // Escape quotes in CSV
        ].map(field => `"${field}"`).join(',');
        
        csvRows.push(row);
      }
      
      const csvContent = csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="campaign-${campaignId}-analytics.csv"`);
      res.send(csvContent);
    }
  } catch (error: any) {
    logger.error('Error exporting campaign analytics:', error);
    res.status(500).json({ error: 'Failed to export analytics' });
  }
});

export default router;
