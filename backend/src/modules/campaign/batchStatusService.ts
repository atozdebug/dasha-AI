/**
 * Batch Status Service
 * Updates batch status based on contact statuses
 */

import { logger } from '../config/logger';
import {
  getBatch,
  getCampaignContacts,
  updateBatch,
  CampaignContactCallStatus,
} from '../../database/callLogRepository';

/**
 * Check and update batch status based on contact statuses
 * Called after webhook updates contact status
 */
export async function updateBatchStatusIfNeeded(batchId: number | null): Promise<void> {
  if (!batchId) return;

  try {
    const batch = await getBatch(batchId);
    if (!batch) return;

    // Only check if batch is running
    if (batch.status !== 'running') return;

    // Get all contacts in this batch
    const allContacts = await getCampaignContacts(batch.campaign_id);
    const batchContacts = allContacts.filter(c => c.batch_id === batchId);

    if (batchContacts.length === 0) return;

    // Count contacts by status
    const finishedStatuses = [
      CampaignContactCallStatus.FINISHED,
      CampaignContactCallStatus.VOICEMAIL,
      CampaignContactCallStatus.FAILED,
      CampaignContactCallStatus.UNAVAILABLE,
    ];

    const completedContacts = batchContacts.filter(c =>
      finishedStatuses.includes(c.call_status as CampaignContactCallStatus)
    ).length;

    const inProgressContacts = batchContacts.filter(c =>
      c.call_status === CampaignContactCallStatus.IN_PROGRESS ||
      c.call_status === CampaignContactCallStatus.QUEUED_IN_DASHA
    ).length;

    // Update processed_leads
    await updateBatch(batchId, {
      processed_leads: completedContacts,
    });

    // Determine batch status
    if (completedContacts === batchContacts.length) {
      // All contacts completed
      await updateBatch(batchId, {
        status: 'completed',
        completed_at: new Date(),
      });
      logger.info(`Batch ${batchId} marked as completed`, {
        batchId,
        totalLeads: batchContacts.length,
        completed: completedContacts,
      });

      // Check if campaign should be marked as completed (all batches done)
      await updateCampaignStatusIfNeeded(batch.campaign_id);
    } else if (completedContacts > 0 && inProgressContacts === 0) {
      // Some completed, none in progress (all remaining are failed/not started)
      await updateBatch(batchId, {
        status: 'partially_completed',
        completed_at: new Date(),
      });
      logger.info(`Batch ${batchId} marked as partially_completed`, {
        batchId,
        totalLeads: batchContacts.length,
        completed: completedContacts,
      });

      // Check if campaign should be marked as completed (all batches done)
      await updateCampaignStatusIfNeeded(batch.campaign_id);
    }
    // If contacts still in progress, keep status as 'running'
  } catch (error: any) {
    logger.error(`Error updating batch status for batch ${batchId}:`, error);
  }
}

/**
 * Check and update campaign status based on batch statuses
 * Campaign should be marked as completed only when ALL batches are completed
 */
export async function updateCampaignStatusIfNeeded(campaignId: number): Promise<void> {
  try {
    const { getBatchesForCampaign, getCampaign, updateCampaign } = await import('../../database/callLogRepository');
    const { CampaignStatus } = await import('../../types/enums');

    const campaign = await getCampaign(campaignId);
    if (!campaign) return;

    // Get all batches for this campaign
    const batches = await getBatchesForCampaign(campaignId);

    if (batches.length === 0) return;

    // If campaign is still pending but batches are completing, set it to running first
    // This handles edge cases where batch completion happens before campaign status update
    if (campaign.status === CampaignStatus.PENDING) {
      // Check if any batch has started (running or completed)
      const hasStartedBatches = batches.some(b =>
        b.status === 'running' || b.status === 'completed' || b.status === 'partially_completed'
      );

      if (hasStartedBatches) {
        await updateCampaign(campaignId, {
          status: CampaignStatus.RUNNING,
        });
        logger.info(`Campaign ${campaignId} status updated to running (was pending)`, {
          campaignId,
        });
        // Update campaign object for subsequent checks
        campaign.status = CampaignStatus.RUNNING;
      } else {
        // No batches started yet, can't update campaign status
        return;
      }
    }

    // Only check if campaign is running (don't update if already completed/failed)
    if (campaign.status !== CampaignStatus.RUNNING) return;

    if (batches.length === 0) return;

    // Check if ALL batches are completed (completed or partially_completed)
    const allBatchesCompleted = batches.every(b =>
      b.status === 'completed' || b.status === 'partially_completed'
    );

    // Check if any batch is still running
    const hasRunningBatches = batches.some(b => b.status === 'running');

    // Only mark campaign as completed if ALL batches are done and NONE are running
    if (allBatchesCompleted && !hasRunningBatches) {
      await updateCampaign(campaignId, {
        status: CampaignStatus.COMPLETED,
      });
      logger.info(`Campaign ${campaignId} marked as completed - all batches finished`, {
        campaignId,
        totalBatches: batches.length,
        completedBatches: batches.filter(b => b.status === 'completed').length,
        partiallyCompletedBatches: batches.filter(b => b.status === 'partially_completed').length,
      });
    }
  } catch (error: any) {
    logger.error(`Error updating campaign status for campaign ${campaignId}:`, error);
  }
}

