/**
 * Webhook Routes
 * Receives call status updates from Dasha
 */

import { Router, Request, Response } from 'express';
import { logger } from '../modules/config/logger';
import {
  getCallLogByCallId,
  updateCallLogByCallId,
  updateCampaignContact,
  getCampaign,
  updateCampaign,
} from '../database/callLogRepository';

const router = Router();

/**
 * POST /api/webhook/dasha
 * Receives webhook events from Dasha (CompletedWebHookPayload and FailedWebHookPayload)
 * 
 * CompletedWebHookPayload structure:
 * - type: "CompletedWebHookPayload"
 * - status: "Completed"
 * - callId: UUID string
 * - durationSeconds: number
 * - result: { finishReason, serviceStatus, failDetails, postCallAnalysis, etc. }
 * - transcription: array of transcript entries
 * - endpoint: phone number (may be null)
 * 
 * FailedWebHookPayload structure:
 * - type: "FailedWebHookPayload"
 * - status: "Failed"
 * - callId: UUID string
 * - errorMessage: string (e.g., "Call was rejected")
 * - durationSeconds: number (typically 0 or missing)
 * - endpoint: phone number (may be null)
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
        origin: req.headers.origin,
      },
    });

    const payload = req.body;
    const callId = payload.callId;

    if (!callId) {
      logger.warn('Webhook received without callId:', JSON.stringify(payload, null, 2));
      return res.status(200).json({ message: 'callId is required, but acknowledged' });
    }

    const webhookType = payload.type || 'unknown';
    const status = payload.status || 'unknown';
    const endpoint = payload.endpoint || 'unknown';

    logger.info(`Webhook received for callId: ${callId}`, {
      type: webhookType,
      status: status,
      endpoint: endpoint,
    });

    // Find the call log by call_id
    const callLog = await getCallLogByCallId(callId);

    if (!callLog) {
      logger.warn(`Call log not found for callId: ${callId}`);
      // Still return 200 to prevent Dasha from retrying
      return res.status(200).json({ message: 'Call log not found, but acknowledged' });
    }

    // Handle CompletedWebHookPayload
    if (webhookType === 'CompletedWebHookPayload' || status === 'Completed') {
      // Extract duration from payload and round to integer (database stores as INTEGER)
      const durationSeconds = Math.round(payload.durationSeconds || 0);
      
      // Extract finish reason (might indicate success or failure)
      const finishReason = payload.result?.finishReason || null;
      const serviceStatus = payload.result?.status || payload.result?.serviceStatus || null;
      
      // Check if call actually failed (even though status is Completed)
      // Some calls complete but with failure reasons
      const isActuallyFailed = 
        serviceStatus === 'Failed' || 
        finishReason?.toLowerCase().includes('fail') ||
        payload.result?.failDetails !== null;

      if (isActuallyFailed) {
        // Call completed but failed
        const errorMessage = finishReason || payload.result?.failDetails || 'Call completed with failure';
        
        await updateCallLogByCallId(callId, {
          status: 'failed',
          duration_seconds: durationSeconds,
          error_message: errorMessage,
          inspector_url: payload.inspectorUrl || null,
          recording_url: payload.recordingUrl || null,
        });

        await updateCampaignContact(callLog.contact_id, {
          call_status: 'failed',
        });

        logger.info(`Call ${callId} completed but failed`, {
          error: errorMessage,
          duration: durationSeconds,
          campaignId: callLog.campaign_id,
        });
      } else {
        // Successful call completion
        await updateCallLogByCallId(callId, {
          status: 'connected',
          duration_seconds: durationSeconds,
          error_message: null,
          inspector_url: payload.inspectorUrl || null,
          recording_url: payload.recordingUrl || null,
        });

        await updateCampaignContact(callLog.contact_id, {
          call_status: 'completed',
        });

        logger.info(`Call ${callId} completed successfully`, {
          duration: durationSeconds,
          finishReason: finishReason,
          campaignId: callLog.campaign_id,
        });

        // Update campaign completed_calls count
        const campaign = await getCampaign(callLog.campaign_id);
        if (campaign) {
          await updateCampaign(callLog.campaign_id, {
            completed_calls: (campaign.completed_calls || 0) + 1,
          });
        }
      }
    }
    // Handle FailedWebHookPayload
    else if (webhookType === 'FailedWebHookPayload' || status === 'Failed') {
      // Extract error information from FailedWebHookPayload
      // Failed webhook has errorMessage field directly
      const errorMessage = 
        payload.errorMessage ||  // Primary field for failed webhooks
        payload.error || 
        payload.reason || 
        payload.result?.failDetails || 
        payload.result?.finishReason || 
        'Call failed';
      
      // Failed calls typically have 0 duration or no durationSeconds field
      // Round to integer (database stores as INTEGER)
      const durationSeconds = Math.round(payload.durationSeconds || 0);

      await updateCallLogByCallId(callId, {
        status: 'failed',
        duration_seconds: durationSeconds,
        error_message: errorMessage,
        inspector_url: payload.inspectorUrl || null,
        recording_url: payload.recordingUrl || null,
      });

      await updateCampaignContact(callLog.contact_id, {
        call_status: 'failed',
      });

      logger.info(`Call ${callId} failed`, {
        error: errorMessage,
        duration: durationSeconds,
        campaignId: callLog.campaign_id,
      });
    } else {
      // Unknown webhook type, log it but don't update
      logger.warn(`Unknown webhook type for callId: ${callId}`, {
        type: webhookType,
        status: status,
        payload: JSON.stringify(payload, null, 2),
      });
    }

    // Always return 200 to acknowledge receipt
    res.status(200).json({ success: true, message: 'Webhook received' });
  } catch (error: any) {
    logger.error('Error processing webhook:', error);
    logger.error('Webhook payload:', JSON.stringify(req.body, null, 2));
    // Still return 200 to prevent Dasha from retrying
    res.status(200).json({ success: false, error: 'Error processing webhook' });
  }
});

export default router;

