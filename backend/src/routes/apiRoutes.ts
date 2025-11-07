/**
 * API Routes
 */

import { Router } from 'express';
import {
  startBulk,
  startCall,
  createCampaign,
  startCampaignRoute,
  deleteCampaignRoute,
} from '../modules/campaign/campaignController';

const router = Router();

// Campaign endpoints (legacy - for backward compatibility)
router.post('/start-bulk', startBulk);
router.post('/start-call', startCall);

// New campaign management endpoints
router.post('/campaigns/create', createCampaign);
router.post('/campaigns/:campaignId/start', startCampaignRoute);
router.delete('/campaigns/:campaignId', deleteCampaignRoute);

export default router;

