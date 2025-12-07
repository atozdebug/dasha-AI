/**
 * Batch Routes
 * Get batch-specific data (contacts, logs)
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import { validateRequest } from '../middleware/validateRequest';
import {
  batchIdSchema,
  contactIdSchema,
} from '../schemas/campaignSchemas';
import {
  getBatch,
  getContactsForBatch,
  getCallLogsForBatch,
  getCallLogsForContact,
} from '../database/callLogRepository';
import { logger } from '../modules/config/logger';

const router = Router();

// All batch routes require authentication
router.use(authenticate);

/**
 * GET /api/batches/:batchId
 * Get a single batch by ID
 */
router.get('/batches/:batchId', validateRequest(batchIdSchema), async (req: Request, res: Response) => {
  try {
    const batchId = parseInt(req.params.batchId);
    
    const batch = await getBatch(batchId);
    
    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    res.json({ batch });
  } catch (error: any) {
    logger.error('Error getting batch:', error);
    res.status(500).json({ error: 'Failed to get batch' });
  }
});

/**
 * GET /api/batches/:batchId/contacts
 * Get contacts for a specific batch
 */
router.get('/batches/:batchId/contacts', validateRequest(batchIdSchema), async (req: Request, res: Response) => {
  try {
    const batchId = parseInt(req.params.batchId);
    
    const contacts = await getContactsForBatch(batchId);
    res.json({ contacts });
  } catch (error: any) {
    logger.error('Error getting batch contacts:', error);
    res.status(500).json({ error: 'Failed to get batch contacts' });
  }
});

/**
 * GET /api/batches/:batchId/logs
 * Get call logs for contacts in a batch
 */
router.get('/batches/:batchId/logs', validateRequest(batchIdSchema), async (req: Request, res: Response) => {
  try {
    const batchId = parseInt(req.params.batchId);
    
    const callLogs = await getCallLogsForBatch(batchId);
    res.json({ callLogs });
  } catch (error: any) {
    logger.error('Error getting batch logs:', error);
    res.status(500).json({ error: 'Failed to get batch logs' });
  }
});

/**
 * GET /api/contacts/:contactId/logs
 * Get call logs for a specific contact
 */
router.get('/contacts/:contactId/logs', validateRequest(contactIdSchema), async (req: Request, res: Response) => {
  try {
    const contactId = parseInt(req.params.contactId);
    
    const callLogs = await getCallLogsForContact(contactId);
    res.json({ callLogs });
  } catch (error: any) {
    logger.error('Error getting contact logs:', error);
    res.status(500).json({ error: 'Failed to get contact logs' });
  }
});

/**
 * GET /api/batches/:batchId/export
 * Export batch analytics as CSV or JSON
 */
router.get('/batches/:batchId/export', validateRequest(batchIdSchema), async (req: Request, res: Response) => {
  try {
    const batchId = parseInt(req.params.batchId);
    const format = (req.query.format as string) || 'csv'; // csv or json
    
    const batch = await getBatch(batchId);
    
    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    // Check if batch is completed or partially completed
    if (batch.status !== 'completed' && batch.status !== 'partially_completed') {
      return res.status(400).json({ error: 'Batch export is only available for completed or partially completed batches' });
    }

    // Get all call logs for this batch with contact and batch info
    const callLogs = await getCallLogsForBatch(batchId);
    
    if (format === 'json') {
      // JSON export
      const exportData = {
        batch: {
          id: batch.id,
          batch_number: batch.batch_number,
          campaign_id: batch.campaign_id,
          status: batch.status,
          total_leads: batch.total_leads,
          processed_leads: batch.processed_leads,
          created_at: batch.created_at,
          started_at: batch.started_at,
          completed_at: batch.completed_at,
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
      res.setHeader('Content-Disposition', `attachment; filename="batch-${batch.batch_number}-analytics.json"`);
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
      res.setHeader('Content-Disposition', `attachment; filename="batch-${batch.batch_number}-analytics.csv"`);
      res.send(csvContent);
    }
  } catch (error: any) {
    logger.error('Error exporting batch analytics:', error);
    res.status(500).json({ error: 'Failed to export batch analytics' });
  }
});

export default router;

