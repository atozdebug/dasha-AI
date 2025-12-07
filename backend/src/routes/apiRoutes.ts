/**
 * API Routes
 */

import { Router } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import { validateRequest } from '../middleware/validateRequest';
import {
  startCallSchema,
  campaignIdSchema,
} from '../schemas/campaignSchemas';
import {
  startBulk,
  startCall,
  createCampaign,
  startCampaignRoute,
  startBatchRoute,
  startAllBatchesRoute,
  deleteCampaignRoute,
} from '../modules/campaign/campaignController';

const router = Router();

// Campaign endpoints (legacy - for backward compatibility)
router.post('/start-bulk', authenticate, startBulk); // CSV upload, skipping auto-validation for now
router.post('/start-call', authenticate, validateRequest(startCallSchema), startCall);

// New campaign management endpoints
router.post('/campaigns/create', authenticate, createCampaign); // CSV upload, skipping auto-validation for now
router.post('/campaigns/:campaignId/start', authenticate, validateRequest(campaignIdSchema), startCampaignRoute);
router.delete('/campaigns/:campaignId', authenticate, validateRequest(campaignIdSchema), deleteCampaignRoute);

// Batch management endpoints
router.post('/batches/:batchId/start', authenticate, startBatchRoute);
router.post('/campaigns/:campaignId/batches/start-all', authenticate, validateRequest(campaignIdSchema), startAllBatchesRoute);

export default router;

