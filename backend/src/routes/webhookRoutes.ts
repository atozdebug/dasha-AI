/**
 * Webhook Routes
 * Receives call status updates from Dasha
 */

import { Router, Request, Response } from 'express';
import { logger } from '../modules/config/logger';
import { processWebhook } from '../modules/webhook/webhookService';

const router = Router();

/**
 * POST /api/webhook/dasha
 * Receives webhook events from Dasha
 */
router.post('/dasha', async (req: Request, res: Response) => {
  try {
    // Log incoming webhook request for debugging
    logger.info('Webhook request received', {
      method: req.method,
      path: req.path,
      headers: {
        'user-agent': req.headers['user-agent'],
        'content-type': req.headers['content-type'],
      },
    });

    // Delegate processing to service
    // We don't await this if we want to return 200 immediately, 
    // but usually it's better to await to catch errors unless it's very slow.
    await processWebhook(req.body);

    // Always return 200 to acknowledge receipt
    res.status(200).json({ success: true, message: 'Webhook processed' });
  } catch (error: any) {
    logger.error('Error processing webhook:', error);
    // Still return 200 to prevent Dasha from retrying indefinitely on logic errors
    res.status(200).json({ success: false, error: 'Error processing webhook' });
  }
});

export default router;
