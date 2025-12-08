/**
 * Batch Start Service
 * Starts a batch by sending all contacts to Dasha's bulk API
 * Dasha handles the queue, concurrency, and execution
 */

import axios from 'axios';
import { config } from '../../config/env';
import { logger } from '../config/logger';
import {
  getBatch,
  getCampaignContacts,
  updateBatch,
  updateCampaignContact,
  createCallLog,
  getCampaign,
  CampaignContactCallStatus,
} from '../../database/callLogRepository';
import { CallLogStatus } from '../../types/enums';

export interface StartBatchResponse {
  success: boolean;
  batchId: number;
  contactsInitiated: number;
  contactsFailed: number;
  errors?: string[];
  message: string;
}

/**
 * Check if error is a network/API error (retryable)
 */
function isNetworkOrApiError(error: any): boolean {
  // Network errors (timeout, connection refused, etc.)
  if (error.code === 'ETIMEDOUT' ||
    error.code === 'ENETUNREACH' ||
    error.code === 'ECONNREFUSED' ||
    error.code === 'ECONNRESET' ||
    error.code === 'EAI_AGAIN') {
    return true;
  }

  // HTTP 5xx errors (server errors - retryable)
  if (error.response?.status >= 500 && error.response?.status < 600) {
    return true;
  }

  // No response (network issue)
  if (!error.response && error.request) {
    return true;
  }

  return false;
}

/**
 * Start a single batch - sends all contacts to Dasha
 */
export async function startBatch(batchId: number): Promise<StartBatchResponse> {
  try {
    // Get batch
    const batch = await getBatch(batchId);
    if (!batch) {
      return {
        success: false,
        batchId,
        contactsInitiated: 0,
        contactsFailed: 0,
        errors: ['Batch not found'],
        message: 'Batch not found',
      };
    }

    // Check batch status
    if (batch.status === 'running') {
      return {
        success: false,
        batchId,
        contactsInitiated: 0,
        contactsFailed: 0,
        errors: ['Batch is already running'],
        message: 'Batch is already in progress',
      };
    }

    if (batch.status === 'completed') {
      return {
        success: false,
        batchId,
        contactsInitiated: 0,
        contactsFailed: 0,
        errors: ['Batch is already completed'],
        message: 'Batch has already been completed',
      };
    }

    // Allow retrying failed batches - check if there are retryable contacts
    if (batch.status === 'failed') {
      // Get contacts to check if any are retryable
      const allContacts = await getCampaignContacts(batch.campaign_id);
      const batchContactsCheck = allContacts.filter(c => c.batch_id === batchId);

      // Contacts that can be retried: ADDED_IN_QUEUE or FAILED (with retry logic)
      const maxRetries = 5; // TODO: Get from config
      const retryableContacts = batchContactsCheck.filter(c => {
        if (c.call_status === CampaignContactCallStatus.ADDED_IN_QUEUE) return true;
        if (c.call_status === CampaignContactCallStatus.FAILED && (c.retry_count || 0) < maxRetries) return true;
        return false;
      });

      if (retryableContacts.length === 0) {
        return {
          success: false,
          batchId,
          contactsInitiated: 0,
          contactsFailed: 0,
          errors: ['No retryable contacts in this batch'],
          message: 'All contacts in this batch have been processed or exceeded retry limit',
        };
      }
      // Allow retry - continue with batch start (will reset batch status to running)
    }

    // Get campaign for agent ID
    const campaign = await getCampaign(batch.campaign_id);
    if (!campaign) {
      return {
        success: false,
        batchId,
        contactsInitiated: 0,
        contactsFailed: 0,
        errors: ['Campaign not found'],
        message: 'Campaign not found',
      };
    }

    // Get contacts in this batch
    const allContacts = await getCampaignContacts(batch.campaign_id);
    let batchContacts = allContacts.filter(c => c.batch_id === batchId);

    // Filter to only retryable contacts (for retrying failed batches)
    const maxRetries = 5; // TODO: Get from config
    batchContacts = batchContacts.filter(c => {
      // Always include ADDED_IN_QUEUE
      if (c.call_status === CampaignContactCallStatus.ADDED_IN_QUEUE) return true;
      // Include FAILED if retry_count hasn't exceeded max
      if (c.call_status === CampaignContactCallStatus.FAILED && (c.retry_count || 0) < maxRetries) return true;
      // Exclude all other statuses (finished, voicemail, in_progress, etc.)
      return false;
    });

    if (batchContacts.length === 0) {
      return {
        success: false,
        batchId,
        contactsInitiated: 0,
        contactsFailed: 0,
        errors: ['No retryable contacts found in batch'],
        message: 'Batch has no retryable contacts',
      };
    }

    // Reset FAILED contacts to ADDED_IN_QUEUE when retrying
    for (const contact of batchContacts) {
      if (contact.call_status === CampaignContactCallStatus.FAILED) {
        await updateCampaignContact(contact.id!, {
          call_status: CampaignContactCallStatus.ADDED_IN_QUEUE,
        });
      }
    }

    // Update batch status to running
    await updateBatch(batchId, {
      status: 'running',
      started_at: new Date(),
    });

    // Update campaign status to running if it's still pending
    const { updateCampaign } = await import('../../database/callLogRepository');
    const { CampaignStatus } = await import('../../types/enums');
    if (campaign.status === CampaignStatus.PENDING) {
      await updateCampaign(batch.campaign_id, {
        status: CampaignStatus.RUNNING,
      });
      logger.info(`Campaign ${batch.campaign_id} status updated to running`, {
        campaignId: batch.campaign_id,
        batchId: batchId,
      });
    }

    // Prepare call configurations for Dasha bulk API
    const callConfigs = batchContacts.map((contact) => {
      const additionalData: Record<string, any> = {};

      if (contact.name) {
        additionalData.name = contact.name;
      }

      // Parse metadata if available
      if (contact.metadata) {
        try {
          const metadata = JSON.parse(contact.metadata);
          Object.assign(additionalData, metadata);
        } catch (e) {
          // Invalid JSON, skip
        }
      }

      const callConfig: {
        endpoint: string;
        priority: number;
        callDeadline: string;
        additionalData?: Record<string, any>;
      } = {
        endpoint: contact.phone,
        priority: 0, // Highest priority for immediate calls
        callDeadline: (() => {
          const deadline = new Date();
          deadline.setDate(deadline.getDate() + 1); // 24 hours from now
          return deadline.toISOString();
        })(),
      };

      if (Object.keys(additionalData).length > 0) {
        callConfig.additionalData = additionalData;
      }

      return callConfig;
    });

    // Send to Dasha bulk API
    let contactsInitiated = 0;
    let contactsFailed = 0;
    const errors: string[] = [];

    try {
      const response = await axios.post(
        'https://blackbox.dasha.ai/api/v1/calls/bulk',
        callConfigs,
        {
          headers: {
            Authorization: `Bearer ${config.dasha.apiKey}`,
            'Content-Type': 'application/json',
          },
          params: {
            agentId: campaign.dasha_agent_id,
          },
        }
      );

      const responseData = Array.isArray(response.data) ? response.data : [];

      // Process responses
      for (let i = 0; i < batchContacts.length; i++) {
        const contact = batchContacts[i];
        const callResponse = responseData[i];

        if (callResponse && callResponse.callId) {
          // Success - create call log and update contact
          await createCallLog({
            campaign_id: batch.campaign_id,
            contact_id: contact.id!,
            call_id: callResponse.callId,
            status: CallLogStatus.INITIATED,
            duration_seconds: 0,
            error_message: null,
            inspector_url: callResponse.inspectorUrl || null,
            recording_url: null,
            started_at: null,
            finished_at: null,
            transcript: null,
            transcript_available: false,
          });

          await updateCampaignContact(contact.id!, {
            call_status: CampaignContactCallStatus.QUEUED_IN_DASHA, // Sent to Dasha, queued there
            last_attempt_at: new Date(),
          });

          contactsInitiated++;
        } else {
          // Failed - update contact status
          const errorMsg = callResponse?.detail || callResponse?.error || 'Call not scheduled';

          await createCallLog({
            campaign_id: batch.campaign_id,
            contact_id: contact.id!,
            call_id: null,
            status: CallLogStatus.FAILED,
            duration_seconds: 0,
            error_message: errorMsg,
            inspector_url: null,
            recording_url: null,
            started_at: null,
            finished_at: null,
            transcript: null,
            transcript_available: false,
          });

          // Get current retry count
          const { prisma } = await import('../config/prisma');
          const currentContact = await prisma.campaignContact.findUnique({
            where: { id: contact.id! },
            select: { retry_count: true },
          });

          await updateCampaignContact(contact.id!, {
            call_status: CampaignContactCallStatus.FAILED,
            retry_count: (currentContact?.retry_count || 0) + 1,
            last_attempt_at: new Date(),
          });

          contactsFailed++;
          errors.push(`${contact.phone}: ${errorMsg}`);
        }
      }

      // Update batch processed count
      await updateBatch(batchId, {
        processed_leads: contactsInitiated,
      });

      logger.info(`Batch ${batchId} started`, {
        batchId,
        campaignId: batch.campaign_id,
        contactsInitiated,
        contactsFailed,
      });

      return {
        success: contactsInitiated > 0,
        batchId,
        contactsInitiated,
        contactsFailed,
        errors: errors.length > 0 ? errors.slice(0, 10) : undefined,
        message: `Batch started: ${contactsInitiated} calls initiated, ${contactsFailed} failed`,
      };
    } catch (error: any) {
      logger.error('Error calling Dasha bulk API:', error);

      const isNetworkError = isNetworkOrApiError(error);

      if (isNetworkError) {
        // Network/API error - don't mark contacts as permanently failed
        // Revert batch to not_started so it can be retried
        await updateBatch(batchId, {
          status: 'not_started',
          started_at: null, // Clear started_at
        });

        // Don't mark contacts as FAILED - keep them as ADDED_IN_QUEUE
        // Just increment retry_count if they were already attempted
        for (const contact of batchContacts) {
          const { prisma } = await import('../config/prisma');
          const currentContact = await prisma.campaignContact.findUnique({
            where: { id: contact.id! },
            select: { call_status: true, retry_count: true },
          });

          // Only update if contact was already attempted, otherwise keep as ADDED_IN_QUEUE
          if (currentContact && currentContact.call_status !== CampaignContactCallStatus.ADDED_IN_QUEUE) {
            await updateCampaignContact(contact.id!, {
              call_status: CampaignContactCallStatus.ADDED_IN_QUEUE, // Reset to queue
              retry_count: (currentContact.retry_count || 0) + 1,
              last_attempt_at: new Date(),
            });
          }
        }

        logger.warn(`Batch ${batchId} failed due to network/API error - can be retried`, {
          batchId,
          error: error.message,
          errorCode: error.code,
        });

        return {
          success: false,
          batchId,
          contactsInitiated: 0,
          contactsFailed: 0,
          errors: [`Network/API error: ${error.message}. You can retry this batch.`],
          message: 'Failed to connect to Dasha API. Please try again.',
        };
      } else {
        // Actual API error (4xx, etc.) or other non-retryable error
        // Mark contacts as failed (existing behavior)
        for (const contact of batchContacts) {
          await createCallLog({
            campaign_id: batch.campaign_id,
            contact_id: contact.id!,
            call_id: null,
            status: CallLogStatus.FAILED,
            duration_seconds: 0,
            error_message: error.message || 'API call failed',
            inspector_url: null,
            recording_url: null,
            started_at: null,
            finished_at: null,
            transcript: null,
            transcript_available: false,
          });

          await updateCampaignContact(contact.id!, {
            call_status: CampaignContactCallStatus.FAILED,
            last_attempt_at: new Date(),
          });
        }

        // Mark batch as failed
        await updateBatch(batchId, {
          status: 'failed',
          completed_at: new Date(),
        });

        return {
          success: false,
          batchId,
          contactsInitiated: 0,
          contactsFailed: batchContacts.length,
          errors: [error.message || 'Failed to start batch'],
          message: 'Failed to start batch',
        };
      }
    }
  } catch (error: any) {
    logger.error(`Error starting batch ${batchId}:`, error);
    return {
      success: false,
      batchId,
      contactsInitiated: 0,
      contactsFailed: 0,
      errors: [error.message || 'Unknown error'],
      message: 'Failed to start batch',
    };
  }
}

/**
 * Start all batches for a campaign
 */
export async function startAllBatches(campaignId: number): Promise<{
  success: boolean;
  batchesStarted: number;
  batchesFailed: number;
  totalInitiated: number;
  totalFailed: number;
  errors?: string[];
  message: string;
}> {
  try {
    const { getBatchesForCampaign } = await import('../../database/callLogRepository');
    const batches = await getBatchesForCampaign(campaignId);

    const notStartedBatches = batches.filter(b =>
      b.status === 'not_started'
    );

    if (notStartedBatches.length === 0) {
      return {
        success: false,
        batchesStarted: 0,
        batchesFailed: 0,
        totalInitiated: 0,
        totalFailed: 0,
        errors: ['No batches to start'],
        message: 'All batches have already been started',
      };
    }

    let batchesStarted = 0;
    let batchesFailed = 0;
    let totalInitiated = 0;
    let totalFailed = 0;
    const errors: string[] = [];

    // Start batches sequentially
    for (const batch of notStartedBatches) {
      const result = await startBatch(batch.id);

      if (result.success) {
        batchesStarted++;
        totalInitiated += result.contactsInitiated;
        totalFailed += result.contactsFailed;
      } else {
        batchesFailed++;
        totalFailed += batch.total_leads;
        if (result.errors) {
          errors.push(...result.errors);
        }
      }

      // Small delay between batches to avoid overwhelming
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Update campaign status to running if any batch started
    if (batchesStarted > 0) {
      const { updateCampaign } = await import('../../database/callLogRepository');
      const { CampaignStatus } = await import('../../types/enums');
      await updateCampaign(campaignId, {
        status: CampaignStatus.RUNNING,
      });
    }

    return {
      success: batchesStarted > 0,
      batchesStarted,
      batchesFailed,
      totalInitiated,
      totalFailed,
      errors: errors.length > 0 ? errors.slice(0, 20) : undefined,
      message: `Started ${batchesStarted} batches: ${totalInitiated} calls initiated, ${totalFailed} failed`,
    };
  } catch (error: any) {
    logger.error(`Error starting all batches for campaign ${campaignId}:`, error);
    return {
      success: false,
      batchesStarted: 0,
      batchesFailed: 0,
      totalInitiated: 0,
      totalFailed: 0,
      errors: [error.message || 'Unknown error'],
      message: 'Failed to start batches',
    };
  }
}

