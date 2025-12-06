/**
 * Campaign Start Service
 * Starts calls for an existing campaign
 */

import { config } from '../../config/env';
import { logger } from '../config/logger';
import {
  getCampaign,
  getCampaignContacts,
  updateCampaign,
  updateCampaignContact,
  createCallLogsBatch,
  CampaignCallLogRecord,
} from '../../database/callLogRepository';
import { processBatchCalls, BatchCallOptions, CallResult } from '../../utils/batchService';
import { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../../types/enums';

export interface StartCampaignResponse {
  success: boolean;
  message?: string;
  initiated?: number;
  failed?: number;
  errors?: string[];
}

/**
 * Start calls for an existing campaign
 */
export async function startCampaign(campaignId: number): Promise<StartCampaignResponse> {
  try {
    // Get campaign
    const campaign = await getCampaign(campaignId);
    if (!campaign) {
      return {
        success: false,
        errors: ['Campaign not found'],
        message: 'Campaign not found',
      };
    }

    if (campaign.status === CampaignStatus.RUNNING) {
      return {
        success: false,
        errors: ['Campaign is already running'],
        message: 'Campaign is already in progress',
      };
    }

    if (campaign.status === CampaignStatus.COMPLETED) {
      return {
        success: false,
        errors: ['Campaign is already completed'],
        message: 'Campaign has already been completed',
      };
    }

    // Get contacts for this campaign
    const contacts = await getCampaignContacts(campaignId);
    // Get pending contacts or failed contacts that haven't exceeded max retries
    const maxRetries = config.campaign.maxRetries;
    const pendingContacts = contacts.filter((c) => {
      if (c.call_status === CampaignContactCallStatus.PENDING) return true;
      if (c.call_status === CampaignContactCallStatus.FAILED && (c.retry_count || 0) < maxRetries) return true;
      return false;
    });

    if (pendingContacts.length === 0) {
      return {
        success: false,
        errors: ['No pending contacts to call'],
        message: 'All contacts have already been processed',
      };
    }

    // Update campaign status to running
    await updateCampaign(campaignId, { status: CampaignStatus.RUNNING });

    // Prepare batch call options
    const batchOptions: BatchCallOptions = {
      agentId: campaign.dasha_agent_id,
      apiKey: config.dasha.apiKey,
      apiUrl: 'https://blackbox.dasha.ai',
    };

    // Convert contacts to rows for batch processing
    // Map to ProcessedRow format: phone -> endpoint for API, name and metadata preserved
    const rows = pendingContacts.map((contact) => {
      const metadata = contact.metadata ? JSON.parse(contact.metadata) : {};
      return {
        phone: contact.phone,
        endpoint: contact.phone, // endpoint is the normalized phone for API calls
        name: contact.name || undefined,
        valid: true,
        ...metadata,
      };
    });

    // Process batch calls
    logger.info(`Starting campaign ${campaignId}: ${pendingContacts.length} contacts`);
    const { results, summary } = await processBatchCalls(rows, batchOptions);

    // Create phone to contact map
    const phoneToContactMap = new Map(pendingContacts.map((c) => [c.phone, c]));

    // Create call logs and update contacts
    const callLogs: Omit<CampaignCallLogRecord, 'id'>[] = [];
    const errors: string[] = [];

    // Process results and update contacts
    for (const result of results) {
      const contact = phoneToContactMap.get(result.endpoint);

      if (contact) {
        const callLog: Omit<CampaignCallLogRecord, 'id'> = {
          campaign_id: campaignId,
          contact_id: contact.id!,
          call_id: result.callId || null,
          status: result.success ? CallLogStatus.INITIATED : CallLogStatus.FAILED,
          duration_seconds: 0,
          error_message: result.error || null,
          timestamp: new Date(), // UTC timestamp
          inspector_url: null,
          recording_url: null,
        };
        callLogs.push(callLog);

        // Update contact status
        const newRetryCount = (contact.retry_count || 0) + 1;
        const shouldRetry = !result.success && newRetryCount < maxRetries;

        // When API returns success, call is initiated/scheduled
        // Mark as 'completed' when call is successfully initiated (job is done from campaign perspective)
        // Mark as 'failed' if call creation failed
        await updateCampaignContact(contact.id!, {
          call_status: result.success ? CampaignContactCallStatus.COMPLETED : CampaignContactCallStatus.FAILED,
          retry_count: newRetryCount,
          last_attempt_at: new Date(), // UTC timestamp
        });

        if (!result.success && result.error) {
          errors.push(`${contact.phone}: ${result.error}`);
        }
      }
    }

    // Save all call logs
    if (callLogs.length > 0) {
      await createCallLogsBatch(callLogs);
    }

    // Update campaign status
    // Re-fetch contacts to get updated statuses after processing
    const updatedContacts = await getCampaignContacts(campaignId);

    // Check if there are any contacts that are still pending or can be retried
    // Once a call is initiated, the contact is marked as 'completed'
    // So we only need to check for pending or retriable failed contacts
    const remainingContacts = updatedContacts.filter((c) => {
      if (c.call_status === CampaignContactCallStatus.PENDING) return true;
      if (c.call_status === CampaignContactCallStatus.FAILED && (c.retry_count || 0) < maxRetries) return true;
      return false;
    });

    // Determine final status
    let finalStatus: CampaignStatus;
    if (remainingContacts.length === 0) {
      // All contacts have been processed (either completed or exceeded max retries)
      // Campaign is complete once all calls are initiated
      finalStatus = CampaignStatus.COMPLETED;
    } else {
      // Some contacts are still pending or can be retried
      // If we successfully initiated at least one call, keep as running
      // Otherwise, mark as failed
      finalStatus = summary.successful > 0 ? CampaignStatus.RUNNING : CampaignStatus.FAILED;
    }

    await updateCampaign(campaignId, {
      status: finalStatus,
      completed_calls: summary.successful,
    });

    logger.info(`Campaign ${campaignId} completed: ${summary.successful} initiated, ${summary.failed} failed`);

    return {
      success: summary.successful > 0,
      initiated: summary.successful,
      failed: summary.failed,
      errors: errors.length > 0 ? errors.slice(0, 10) : undefined,
      message: `Campaign completed: ${summary.successful} calls initiated, ${summary.failed} failed`,
    };
  } catch (error: any) {
    logger.error(`Error starting campaign ${campaignId}:`, error);

    // Update campaign status to failed
    try {
      await updateCampaign(campaignId, { status: CampaignStatus.FAILED });
    } catch (updateError) {
      logger.error('Failed to update campaign status to failed:', updateError);
    }

    return {
      success: false,
      errors: [error.message || 'Unknown error'],
      message: 'Failed to start campaign',
    };
  }
}

