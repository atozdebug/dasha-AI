/**
 * API Routes
 */

import { Router } from 'express';
import { authenticate } from '../modules/auth/authMiddleware';
import {
  startBulk,
  startCall,
  createCampaign,
  startCampaignRoute,
  deleteCampaignRoute,
} from '../modules/campaign/campaignController';

const router = Router();

// Campaign endpoints (legacy - for backward compatibility)
router.post('/start-bulk', authenticate, startBulk);
router.post('/start-call', authenticate, startCall);

// New campaign management endpoints
router.post('/campaigns/create', authenticate, createCampaign);
router.post('/campaigns/:campaignId/start', authenticate, startCampaignRoute);
router.delete('/campaigns/:campaignId', authenticate, deleteCampaignRoute);

export default router;

