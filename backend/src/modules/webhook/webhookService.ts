import { logger } from '../config/logger';
import {
  getCallLogByCallId,
  updateCallLogByCallId,
  updateCampaignContact,
  getCampaign,
  updateCampaign,
} from '../../database/callLogRepository';
import { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../../types/enums';

interface WebhookPayload {
  type?: string;
  status?: string;
  callId?: string;
  durationSeconds?: number;
  endpoint?: string;
  result?: {
    finishReason?: string;
    status?: string;
    serviceStatus?: string;
    failDetails?: string;
  };
  errorMessage?: string;
  error?: string;
  reason?: string;
  inspectorUrl?: string;
  recordingUrl?: string;
}

/**
 * Process incoming Dasha webhook
 */
export async function processWebhook(payload: WebhookPayload): Promise<void> {
  const callId = payload.callId;

  if (!callId) {
    logger.warn('Webhook received without callId:', JSON.stringify(payload, null, 2));
    return;
  }

  const webhookType = payload.type || 'unknown';
  const status = payload.status || 'unknown';
  const endpoint = payload.endpoint || 'unknown';

  logger.info(`Processing webhook for callId: ${callId}`, {
    type: webhookType,
    status: status,
    endpoint: endpoint,
  });

  // Find the call log by call_id
  const callLog = await getCallLogByCallId(callId);

  if (!callLog) {
    logger.warn(`Call log not found for callId: ${callId}`);
    return;
  }

  // Handle CompletedWebHookPayload
  if (webhookType === 'CompletedWebHookPayload' || status === 'Completed') {
    await handleCompletedCall(callId, payload, callLog);
  }
  // Handle FailedWebHookPayload
  else if (webhookType === 'FailedWebHookPayload' || status === 'Failed') {
    await handleFailedCall(callId, payload, callLog);
  } else {
    // Unknown webhook type
    logger.warn(`Unknown webhook type for callId: ${callId}`, {
      type: webhookType,
      status: status,
    });
  }
}

/**
 * Handle completed call logic
 */
async function handleCompletedCall(callId: string, payload: WebhookPayload, callLog: any) {
  const durationSeconds = Math.round(payload.durationSeconds || 0);
  
  const finishReason = payload.result?.finishReason || null;
  const serviceStatus = payload.result?.status || payload.result?.serviceStatus || null;
  
  // Check if call actually failed (even though status is Completed)
  const isActuallyFailed = 
    serviceStatus === 'Failed' || 
    (finishReason && finishReason.toLowerCase().includes('fail')) ||
    payload.result?.failDetails != null;

  if (isActuallyFailed) {
    const errorMessage = finishReason || payload.result?.failDetails || 'Call completed with failure';
    
    await updateCallLogByCallId(callId, {
      status: CallLogStatus.FAILED,
      duration_seconds: durationSeconds,
      error_message: errorMessage,
      inspector_url: payload.inspectorUrl || null,
      recording_url: payload.recordingUrl || null,
    });

    await updateCampaignContact(callLog.contact_id, {
      call_status: CampaignContactCallStatus.FAILED,
    });

    logger.info(`Call ${callId} completed but failed`, {
      error: errorMessage,
      duration: durationSeconds,
      campaignId: callLog.campaign_id,
    });
  } else {
    // Successful call completion
    await updateCallLogByCallId(callId, {
      status: CallLogStatus.CONNECTED,
      duration_seconds: durationSeconds,
      error_message: null,
      inspector_url: payload.inspectorUrl || null,
      recording_url: payload.recordingUrl || null,
    });

    await updateCampaignContact(callLog.contact_id, {
      call_status: CampaignContactCallStatus.COMPLETED,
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

/**
 * Handle failed call logic
 */
async function handleFailedCall(callId: string, payload: WebhookPayload, callLog: any) {
  const errorMessage = 
    payload.errorMessage || 
    payload.error || 
    payload.reason || 
    payload.result?.failDetails || 
    payload.result?.finishReason || 
    'Call failed';
  
  const durationSeconds = Math.round(payload.durationSeconds || 0);

  await updateCallLogByCallId(callId, {
    status: CallLogStatus.FAILED,
    duration_seconds: durationSeconds,
    error_message: errorMessage,
    inspector_url: payload.inspectorUrl || null,
    recording_url: payload.recordingUrl || null,
  });

  await updateCampaignContact(callLog.contact_id, {
    call_status: CampaignContactCallStatus.FAILED,
  });

  logger.info(`Call ${callId} failed`, {
    error: errorMessage,
    duration: durationSeconds,
    campaignId: callLog.campaign_id,
  });
}

