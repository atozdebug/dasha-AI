import { logger } from '../config/logger';
import {
  getCallLogByCallId,
  updateCallLogByCallId,
  updateCampaignContact,
  getCampaign,
  updateCampaign,
} from '../../database/callLogRepository';
import { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../../types/enums';
import { updateBatchStatusIfNeeded } from '../campaign/batchStatusService';

interface WebhookPayload {
  type?: string;
  status?: string;
  callId?: string;
  agentId?: string;
  orgId?: string;
  serverJobId?: string;
  callType?: string;
  durationSeconds?: number;
  endpoint?: string | null;
  createdTime?: string;        // ISO 8601 timestamp when call started
  completedTime?: string;      // ISO 8601 timestamp when call finished
  transcription?: Array<{      // Transcript from Dasha (at root level, not in result)
    speaker: string;
    name?: string | null;
    text: string;
    startTime?: string;
    endTime?: string;
  }>;
  result?: {
    finishReason?: string;
    status?: string;
    serviceStatus?: string;
    failDetails?: string | null;
    postCallAnalysis?: {        // Post-call analysis (if AMD/analysis is enabled)
      [key: string]: any;        // Structure varies, may include AMD results
    };
    transferInformation?: Array<{
      durationSeconds?: number;
    }>;
  };
  errorMessage?: string;
  error?: string;
  reason?: string;
  reasonMessage?: string;      // For CallDeadLineWebHookPayload
  inspectorUrl?: string;
  recordingUrl?: string | null;
  recordId?: string;           // Recording ID for fetching audio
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

  // Handle StartWebHookPayload (can be "Queued" or "Running")
  if (webhookType === 'StartWebHookPayload' || status === 'Queued' || status === 'Running') {
    await handleStartCall(callId, payload, callLog, status);
  }
  // Handle CompletedWebHookPayload
  else if (webhookType === 'CompletedWebHookPayload' || status === 'Completed') {
    await handleCompletedCall(callId, payload, callLog);
  }
  // Handle FailedWebHookPayload
  else if (webhookType === 'FailedWebHookPayload' || status === 'Failed') {
    await handleFailedCall(callId, payload, callLog);
  }
  // Handle CallDeadLineWebHookPayload
  else if (webhookType === 'CallDeadLineWebHookPayload' || status === 'Canceled') {
    await handleDeadlineExceeded(callId, payload, callLog);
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
 * 
 * NOTE: Voicemail detection is experimental and may not work reliably
 * without AMD (Answering Machine Detection) feature enabled in agent config.
 * See VOICEMAIL_DETECTION_NOTES.md for details.
 */
async function handleCompletedCall(callId: string, payload: WebhookPayload, callLog: any) {
  const durationSeconds = Math.round(payload.durationSeconds || 0);

  const finishReason = payload.result?.finishReason || null;
  const serviceStatus = payload.result?.status || payload.result?.serviceStatus || null;

  // Log full payload for debugging (helps verify what Dasha actually sends)
  logger.debug(`Webhook payload for callId ${callId}:`, JSON.stringify(payload, null, 2));

  // Parse timestamps
  const startedAt = payload.createdTime ? new Date(payload.createdTime) : null;
  const finishedAt = payload.completedTime ? new Date(payload.completedTime) : null;

  // Process transcript if available (transcription is at root level, not in result)
  let transcript: string | null = null;
  let transcriptAvailable = false;
  if (payload.transcription && Array.isArray(payload.transcription)) {
    transcript = payload.transcription
      .map((t: any) => `[${t.speaker || 'unknown'}]: ${t.text || ''}`)
      .join('\n');
    transcriptAvailable = transcript.length > 0;
  }

  // Determine recording URL
  let recordingUrl = payload.recordingUrl || null;
  if (!recordingUrl && payload.recordId) {
    // Construct recording URL from recordId
    recordingUrl = `https://blackbox.dasha.ai/api/v1/calls/media/${payload.recordId}`;
  }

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
      recording_url: recordingUrl,
      started_at: startedAt,
      finished_at: finishedAt,
      transcript: transcript,
      transcript_available: transcriptAvailable,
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
    // Check for voicemail detection
    // NOTE: Dasha doesn't provide explicit voicemail status in standard webhooks
    // Voicemail detection requires AMD (Answering Machine Detection) feature
    // which must be configured in the agent DSL file (asyncamd.dsl)
    // Results may come through postCallAnalysis if AMD is enabled

    let isVoicemail = false;

    // Method 1: Check postCallAnalysis (if AMD is enabled in agent)
    if (payload.result?.postCallAnalysis) {
      const analysis = payload.result.postCallAnalysis;
      // AMD results may be in various formats, check common patterns
      const analysisStr = JSON.stringify(analysis).toLowerCase();
      if (analysisStr.includes('voicemail') ||
        analysisStr.includes('vm') ||
        analysisStr.includes('answering machine')) {
        isVoicemail = true;
        logger.info(`Voicemail detected via postCallAnalysis for callId: ${callId}`);
      }
    }

    // Method 2: Check finishReason as fallback (inferred, not guaranteed)
    // This is a heuristic approach - Dasha doesn't guarantee voicemail in finishReason
    if (!isVoicemail && finishReason) {
      const finishReasonLower = finishReason.toLowerCase();
      // Only check if finishReason explicitly mentions voicemail-related terms
      // This is conservative to avoid false positives
      if (finishReasonLower.includes('voicemail') ||
        finishReasonLower.includes('answering machine detected')) {
        isVoicemail = true;
        logger.info(`Voicemail inferred from finishReason for callId: ${callId}`, {
          finishReason,
          note: 'This is inferred, not guaranteed by Dasha API'
        });
      }
    }

    // Determine contact status
    const contactStatus = isVoicemail
      ? CampaignContactCallStatus.VOICEMAIL
      : CampaignContactCallStatus.FINISHED;

    // Successful call completion
    await updateCallLogByCallId(callId, {
      status: CallLogStatus.CONNECTED,
      duration_seconds: durationSeconds,
      error_message: null,
      inspector_url: payload.inspectorUrl || null,
      recording_url: recordingUrl,
      started_at: startedAt,
      finished_at: finishedAt,
      transcript: transcript,
      transcript_available: transcriptAvailable,
    });

    // Get contact to find batch_id
    const { prisma } = await import('../config/prisma');
    const contact = await prisma.campaignContact.findUnique({
      where: { id: callLog.contact_id },
      select: { batch_id: true },
    });

    await updateCampaignContact(callLog.contact_id, {
      call_status: contactStatus,
    });

    // Update batch status if needed
    if (contact?.batch_id) {
      await updateBatchStatusIfNeeded(contact.batch_id);
    }

    logger.info(`Call ${callId} completed successfully`, {
      duration: durationSeconds,
      finishReason: finishReason,
      status: contactStatus,
      isVoicemail,
      campaignId: callLog.campaign_id,
    });

    // Update campaign completed_calls count (only for finished calls, not voicemail)
    if (!isVoicemail) {
      const campaign = await getCampaign(callLog.campaign_id);
      if (campaign) {
        await updateCampaign(callLog.campaign_id, {
          completed_calls: (campaign.completed_calls || 0) + 1,
        });
      }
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

  // Parse timestamps
  const startedAt = payload.createdTime ? new Date(payload.createdTime) : null;
  const finishedAt = payload.completedTime ? new Date(payload.completedTime) : null;

  // Determine recording URL
  let recordingUrl = payload.recordingUrl || null;
  if (!recordingUrl && payload.recordId) {
    recordingUrl = `https://blackbox.dasha.ai/api/v1/calls/media/${payload.recordId}`;
  }

  // Check if error indicates unavailable (invalid number, unreachable, rejected, busy)
  const errorLower = errorMessage.toLowerCase();
  const isUnavailable =
    errorLower.includes('invalid') ||
    errorLower.includes('unreachable') ||
    errorLower.includes('rejected') ||
    errorLower.includes('busy') ||
    errorLower.includes('no answer') ||
    errorLower.includes('not available') ||
    errorLower.includes('disconnected') ||
    errorLower.includes('number not in service');

  // Determine contact status
  const contactStatus = isUnavailable
    ? CampaignContactCallStatus.UNAVAILABLE
    : CampaignContactCallStatus.FAILED;

  await updateCallLogByCallId(callId, {
    status: CallLogStatus.FAILED,
    duration_seconds: durationSeconds,
    error_message: errorMessage,
    inspector_url: payload.inspectorUrl || null,
    recording_url: recordingUrl,
    started_at: startedAt,
    finished_at: finishedAt,
    transcript: null,
    transcript_available: false,
  });

  // Get contact to find batch_id
  const { prisma } = await import('../config/prisma');
  const contact = await prisma.campaignContact.findUnique({
    where: { id: callLog.contact_id },
    select: { batch_id: true },
  });

  await updateCampaignContact(callLog.contact_id, {
    call_status: contactStatus,
  });

  // Update batch status if needed
  if (contact?.batch_id) {
    await updateBatchStatusIfNeeded(contact.batch_id);
  }

  logger.info(`Call ${callId} failed`, {
    error: errorMessage,
    status: contactStatus,
    isUnavailable,
    duration: durationSeconds,
    campaignId: callLog.campaign_id,
  });
}

/**
 * Handle start call logic (when call is queued/started)
 * 
 * Status flow:
 * - "Queued": Call is queued in Dasha's system (not started yet)
 * - "Running": Call is actually in progress (dialing/connected)
 */
async function handleStartCall(callId: string, payload: WebhookPayload, callLog: any, status: string) {
  const { prisma } = await import('../config/prisma');
  const contact = await prisma.campaignContact.findUnique({
    where: { id: callLog.contact_id },
    select: { call_status: true },
  });

  if (status === 'Running') {
    // Call is actually running - update started_at and set to IN_PROGRESS
    const startedAt = payload.createdTime ? new Date(payload.createdTime) : new Date();

    await updateCallLogByCallId(callId, {
      started_at: startedAt,
    });

    // Update contact status to IN_PROGRESS (call is actually going)
    await updateCampaignContact(callLog.contact_id, {
      call_status: CampaignContactCallStatus.IN_PROGRESS,
    });

    logger.info(`Call ${callId} is running`, {
      startedAt,
      campaignId: callLog.campaign_id,
    });
  } else if (status === 'Queued') {
    // Call is queued in Dasha - confirm it's queued (status should already be QUEUED_IN_DASHA)
    // If status is still ADDED_IN_QUEUE, update to QUEUED_IN_DASHA
    if (contact && contact.call_status === CampaignContactCallStatus.ADDED_IN_QUEUE) {
      await updateCampaignContact(callLog.contact_id, {
        call_status: CampaignContactCallStatus.QUEUED_IN_DASHA,
      });
    }

    logger.info(`Call ${callId} queued in Dasha`, {
      campaignId: callLog.campaign_id,
    });
  }
}

/**
 * Handle deadline exceeded logic (when call deadline is reached)
 */
async function handleDeadlineExceeded(callId: string, payload: WebhookPayload, callLog: any) {
  const errorMessage = payload.reasonMessage || payload.reason || 'Call deadline exceeded';

  // Parse timestamps (may be invalid default dates from Dasha)
  let startedAt: Date | null = null;
  let finishedAt: Date | null = null;
  
  if (payload.createdTime && payload.createdTime !== '0001-01-01T00:00:00+00:00') {
    startedAt = new Date(payload.createdTime);
  }
  if (payload.completedTime && payload.completedTime !== '0001-01-01T00:00:00+00:00') {
    finishedAt = new Date(payload.completedTime);
  }

  // If timestamps are invalid, use current time
  if (!finishedAt) {
    finishedAt = new Date();
  }

  const durationSeconds = finishedAt && startedAt 
    ? Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)
    : 0;

  await updateCallLogByCallId(callId, {
    status: CallLogStatus.FAILED,
    duration_seconds: durationSeconds,
    error_message: errorMessage,
    inspector_url: payload.inspectorUrl || null,
    recording_url: payload.recordingUrl || null,
    started_at: startedAt,
    finished_at: finishedAt,
    transcript: null,
    transcript_available: false,
  });

  // Get contact to find batch_id
  const { prisma } = await import('../config/prisma');
  const contact = await prisma.campaignContact.findUnique({
    where: { id: callLog.contact_id },
    select: { batch_id: true },
  });

  // Mark contact as unavailable (deadline exceeded means call couldn't be completed)
  await updateCampaignContact(callLog.contact_id, {
    call_status: CampaignContactCallStatus.UNAVAILABLE,
  });

  // Update batch status if needed
  if (contact?.batch_id) {
    await updateBatchStatusIfNeeded(contact.batch_id);
  }

  logger.info(`Call ${callId} deadline exceeded`, {
    error: errorMessage,
    duration: durationSeconds,
    campaignId: callLog.campaign_id,
  });
}

