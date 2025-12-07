/**
 * Campaign Controller
 * Express route handlers for campaign endpoints
 */

import { Request, Response } from 'express';
import multer from 'multer';
import { startBulkCampaign, startSingleCall } from './campaignService';
import { createCampaignOnly } from './campaignCreateService';
import { startBatch, startAllBatches } from './batchStartService';
import { deleteCampaign } from '../../database/callLogRepository';
import { logger } from '../config/logger';

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
});

/**
 * POST /api/start-bulk
 * Start bulk campaign from CSV file or JSON leads
 */
export const startBulk = [
  upload.single('csv'),
  async (req: Request, res: Response) => {
    try {
      const csvFile = req.file;
      const leads = req.body.leads ? JSON.parse(req.body.leads) : undefined;

      // Handle CSV upload or JSON leads
      const request = csvFile
        ? { csvData: csvFile.buffer }
        : leads
        ? { leads }
        : {};

      const result = await startBulkCampaign(request);

      if (result.success) {
        res.status(200).json(result);
      } else {
        res.status(400).json(result);
      }
    } catch (error: any) {
      logger.error('Error in startBulk:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: error.message,
      });
    }
  },
];

/**
 * POST /api/campaigns/create
 * Create a new campaign (without starting calls)
 */
export const createCampaign = [
  upload.single('csv'),
  async (req: Request, res: Response) => {
    try {
      const { name, agentId, leads } = req.body;

      if (!name || !agentId) {
        return res.status(400).json({
          success: false,
          message: 'Campaign name and agent ID are required',
        });
      }

      const csvFile = req.file;
      const leadsArray = leads ? JSON.parse(leads) : undefined;

      // Get batch size from request (optional, defaults to 200)
      const batchSize = req.body.batchSize ? parseInt(req.body.batchSize) : undefined;

      const request = {
        name,
        agentId,
        batchSize, // User-selected batch size during upload
        csvData: csvFile?.buffer,
        leads: leadsArray,
      };

      const result = await createCampaignOnly(request);

      if (result.success) {
        res.status(201).json(result);
      } else {
        res.status(400).json(result);
      }
    } catch (error: any) {
      logger.error('Error in createCampaign:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: error.message,
      });
    }
  },
];

/**
 * POST /api/campaigns/:campaignId/start
 * Start all batches for a campaign (legacy endpoint - use batch endpoints instead)
 */
export const startCampaignRoute = async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);

    // Use new batch start service
    const result = await startAllBatches(campaignId);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error: any) {
    logger.error('Error in startCampaign:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message,
    });
  }
};

/**
 * POST /api/batches/:batchId/start
 * Start a single batch
 */
export const startBatchRoute = async (req: Request, res: Response) => {
  try {
    const batchId = parseInt(req.params.batchId);

    if (isNaN(batchId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid batch ID',
      });
    }

    const result = await startBatch(batchId);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error: any) {
    logger.error('Error in startBatch:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message,
    });
  }
};

/**
 * POST /api/campaigns/:campaignId/batches/start-all
 * Start all batches for a campaign
 */
export const startAllBatchesRoute = async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);

    if (isNaN(campaignId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid campaign ID',
      });
    }

    const result = await startAllBatches(campaignId);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error: any) {
    logger.error('Error in startAllBatches:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message,
    });
  }
};

/**
 * DELETE /api/campaigns/:campaignId
 * Delete a campaign
 */
export const deleteCampaignRoute = async (req: Request, res: Response) => {
  try {
    const campaignId = parseInt(req.params.campaignId);

    // Validation handled by middleware now
    // if (isNaN(campaignId)) { ... }

    await deleteCampaign(campaignId);
    res.status(200).json({
      success: true,
      message: 'Campaign deleted successfully',
    });
  } catch (error: any) {
    logger.error('Error in deleteCampaign:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message,
    });
  }
};

/**
 * POST /api/start-call
 * Start a single test call
 */
export const startCall = async (req: Request, res: Response) => {
  try {
    const { endpoint, name } = req.body;

    // Validation handled by middleware now
    // if (!endpoint) { ... }

    const result = await startSingleCall(endpoint, name);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error: any) {
    logger.error('Error in startCall:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message,
    });
  }
};

