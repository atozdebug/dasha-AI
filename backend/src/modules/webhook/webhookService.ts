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

// Derive a user-friendly reason string from webhook fields
function getReason({
  serviceStatus,
  failDetails,
  finishReason,
  isUnavailable = false,
  isVoicemail = false,
}: {
  serviceStatus?: string | null;
  failDetails?: string | null;
  finishReason?: string | null;
  isUnavailable?: boolean;
  isVoicemail?: boolean;
}): string | null {
  const fd = failDetails?.toLowerCase() || '';
  const fr = finishReason?.toLowerCase() || '';
  const ss = serviceStatus || '';

  if (isVoicemail) return 'Voicemail / IVR';

  // Unavailable reasons
  if (isUnavailable) {
    if (ss === 'Busy' || fd.includes('busy') || fd.includes('486')) return 'Busy';
    if (ss === 'NoAnswer' || fd.includes('no answer') || fd.includes('480')) return 'No answer';
    if (
      fd.includes('invalid') ||
      fd.includes('unreachable') ||
      fd.includes('wrong number') ||
      fd.includes('number not in service') ||
      fd.includes('rejected')
    ) {
      return 'Invalid or unreachable number';
    }
    return 'Call unavailable';
  }

  // Failed/system reasons
  if (ss === 'ConnectionError' && !fd) return 'Connection error';
  if (ss === 'Failed') return 'Call failed';
  if (fd) return failDetails!;
  if (finishReason) return finishReason!;
  return null;
}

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
 * Status detection priority:
 * 1. IVR/Voicemail (result.status === "IVR")
 * 2. Unavailable (Busy, NoAnswer, ConnectionError)
 * 3. Failed (system/telephony errors)
 * 4. Successful (Finished or Voicemail via postCallAnalysis)
 */
async function handleCompletedCall(callId: string, payload: WebhookPayload, callLog: any) {
  const durationSeconds = Math.round(payload.durationSeconds || 0);

  const finishReason = payload.result?.finishReason || null;
  const resultStatus = payload.result?.status || null;
  const serviceStatus = payload.result?.serviceStatus || null;
  const failDetails = payload.result?.failDetails || null;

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

  // Get contact to find batch_id (used in all branches)
  const { prisma } = await import('../config/prisma');
  const contact = await prisma.campaignContact.findUnique({
    where: { id: callLog.contact_id },
    select: { batch_id: true },
  });

  // STEP 1: Check for IVR/Voicemail detection (highest priority)
  // IVR detection is indicated by result.status === "IVR" or finishReason containing "IVR detected"
  const isIVRVoicemail =
    resultStatus === 'IVR' ||
    (finishReason && (
      finishReason.toLowerCase().includes('ivr detected') ||
      finishReason.toLowerCase().includes('ivr')
    ));

  if (isIVRVoicemail) {
    // Voicemail detected - call was connected but went to voicemail
    const reason = getReason({
      serviceStatus,
      failDetails,
      finishReason,
      isVoicemail: true,
    });

    await updateCallLogByCallId(callId, {
      status: CallLogStatus.CONNECTED, // Call was connected, just went to voicemail
      duration_seconds: durationSeconds,
      error_message: null, // No error for voicemail outcome
      inspector_url: payload.inspectorUrl || null,
      recording_url: recordingUrl,
      started_at: startedAt,
      finished_at: finishedAt,
      transcript: transcript,
      transcript_available: transcriptAvailable,
    });

    await updateCampaignContact(callLog.contact_id, {
      call_status: CampaignContactCallStatus.VOICEMAIL,
    });

    if (contact?.batch_id) {
      await updateBatchStatusIfNeeded(contact.batch_id);
    }

    logger.info(`Call ${callId} completed - IVR/Voicemail detected`, {
      finishReason,
      duration: durationSeconds,
      campaignId: callLog.campaign_id,
    });
    return; // Exit early, voicemail handled
  }

  // STEP 2: Check for unavailable scenarios (Busy, NoAnswer, rejected, invalid number)
  // These should be marked as UNAVAILABLE, not FAILED
  // Note: ConnectionError can be either system error (FAILED) or invalid number (UNAVAILABLE)
  // We check failDetails to distinguish - if it contains invalid/unreachable, it's UNAVAILABLE
  const isUnavailable =
    serviceStatus === 'Busy' ||
    serviceStatus === 'NoAnswer' ||
    (serviceStatus === 'ConnectionError' && failDetails && (
      failDetails.toLowerCase().includes('invalid') ||
      failDetails.toLowerCase().includes('unreachable') ||
      failDetails.toLowerCase().includes('wrong number')
    )) ||
    (failDetails && (
      failDetails.toLowerCase().includes('busy') ||
      failDetails.toLowerCase().includes('no answer') ||
      failDetails.toLowerCase().includes('temporarily unavailable') ||
      failDetails.toLowerCase().includes('invalid') ||
      failDetails.toLowerCase().includes('unreachable') ||
      failDetails.toLowerCase().includes('rejected') ||
      failDetails.toLowerCase().includes('486') || // Busy here
      failDetails.toLowerCase().includes('480')    // Temporarily Unavailable
    ));

  if (isUnavailable) {
    // Determine proper error message/reason
    const errorMessage = getReason({
      serviceStatus,
      failDetails,
      finishReason,
      isUnavailable: true,
    }) || 'Call unavailable';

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
      call_status: CampaignContactCallStatus.UNAVAILABLE,
    });

    if (contact?.batch_id) {
      await updateBatchStatusIfNeeded(contact.batch_id);
    }

    logger.info(`Call ${callId} completed but unavailable`, {
      error: errorMessage,
      serviceStatus,
      duration: durationSeconds,
      campaignId: callLog.campaign_id,
    });
    return; // Exit early, unavailable handled
  }

  // STEP 3: Check if call actually failed (system/telephony errors)
  // Only mark as FAILED if it's a real system/telephony error, not unavailable scenarios
  // ConnectionError without invalid/unreachable indicators is treated as system error
  const isActuallyFailed =
    resultStatus === 'Failed' ||
    serviceStatus === 'Failed' ||
    (serviceStatus === 'ConnectionError' && !isUnavailable) || // ConnectionError that's not unavailable = system error
    (finishReason && finishReason.toLowerCase().includes('fail')) ||
    (failDetails && !isUnavailable); // Only if not already marked as unavailable

  if (isActuallyFailed) {
    // Determine proper error message/reason
    const errorMessage = getReason({
      serviceStatus,
      failDetails,
      finishReason,
    }) || 'Call completed with failure';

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

    if (contact?.batch_id) {
      await updateBatchStatusIfNeeded(contact.batch_id);
    }

    logger.info(`Call ${callId} completed but failed`, {
      error: errorMessage,
      duration: durationSeconds,
      campaignId: callLog.campaign_id,
    });
    return; // Exit early, failure handled
  }

  // STEP 4: Successful call completion (no voicemail, no failures)
  // Check for voicemail detection via postCallAnalysis (legacy method)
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
    error_message: null, // No error for successful calls
    inspector_url: payload.inspectorUrl || null,
    recording_url: recordingUrl,
    started_at: startedAt,
    finished_at: finishedAt,
    transcript: transcript,
    transcript_available: transcriptAvailable,
  });

  await updateCampaignContact(callLog.contact_id, {
    call_status: contactStatus,
  });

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

/**
 * Handle failed call logic
 * 
 * FailedWebHookPayload is sent when call fails before completion.
 * Need to distinguish between UNAVAILABLE (busy, no answer, rejected) and FAILED (system errors).
 */
async function handleFailedCall(callId: string, payload: WebhookPayload, callLog: any) {
  const finishReason = payload.result?.finishReason || null;
  const serviceStatus = payload.result?.serviceStatus || null;
  const failDetails = payload.result?.failDetails || null;

  // Determine proper error message/reason (priority: failDetails > finishReason > errorMessage > error > reason)
  const errorMessage =
    getReason({
      serviceStatus,
      failDetails,
      finishReason,
      isUnavailable: false,
      isVoicemail: false,
    }) ||
    payload.errorMessage ||
    payload.error ||
    payload.reason ||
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

  // Check if error indicates unavailable (invalid number, unreachable, rejected, busy, no answer)
  // Priority: Check serviceStatus first, then failDetails, then error message content
  const isUnavailable =
    serviceStatus === 'Busy' ||
    serviceStatus === 'NoAnswer' ||
    serviceStatus === 'ConnectionError' ||
    (failDetails && (
      failDetails.toLowerCase().includes('busy') ||
      failDetails.toLowerCase().includes('no answer') ||
      failDetails.toLowerCase().includes('temporarily unavailable') ||
      failDetails.toLowerCase().includes('wrong number') ||
      failDetails.toLowerCase().includes('invalid') ||
      failDetails.toLowerCase().includes('unreachable') ||
      failDetails.toLowerCase().includes('rejected') ||
      failDetails.toLowerCase().includes('486') || // Busy here
      failDetails.toLowerCase().includes('480')    // Temporarily Unavailable
    )) ||
    (errorMessage && (
      errorMessage.toLowerCase().includes('invalid') ||
      errorMessage.toLowerCase().includes('unreachable') ||
      errorMessage.toLowerCase().includes('rejected') ||
      errorMessage.toLowerCase().includes('busy') ||
      errorMessage.toLowerCase().includes('no answer') ||
      errorMessage.toLowerCase().includes('not available') ||
      errorMessage.toLowerCase().includes('disconnected') ||
      errorMessage.toLowerCase().includes('number not in service')
    ));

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
    serviceStatus,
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

