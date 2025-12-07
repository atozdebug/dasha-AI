/**
 * Batch Creation Service
 * Creates batches from campaign contacts
 * 
 * NOTE: Batches are now primarily created during campaign upload (in campaignCreateService).
 * This service can be used to recreate batches if needed.
 */

import { logger } from '../config/logger';
import {
    getCampaign,
    getCampaignContacts,
    createBatch,
    updateContactsBatchId,
    CampaignContactRecord,
} from '../../database/callLogRepository';
import { CampaignStatus, CampaignContactCallStatus } from '../../types/enums';

export interface CreateBatchesResponse {
    success: boolean;
    batchesCreated: number;
    totalContacts: number;
    batches: Array<{
        batchId: number;
        batchNumber: number;
        contactCount: number;
    }>;
    errors?: string[];
    message: string;
}

/**
 * Create batches for a campaign (for recreating batches if needed)
 * 
 * @param campaignId Campaign ID
 * @param batchSize Optional batch size (uses campaign's batch_size if not provided)
 */
export async function createBatchesForCampaign(
    campaignId: number,
    batchSize?: number
): Promise<CreateBatchesResponse> {
    try {
        // Get campaign
        const campaign = await getCampaign(campaignId);
        if (!campaign) {
            return {
                success: false,
                batchesCreated: 0,
                totalContacts: 0,
                batches: [],
                errors: ['Campaign not found'],
                message: 'Campaign not found',
            };
        }

        // Check if campaign is already running
        if (campaign.status === CampaignStatus.RUNNING) {
            return {
                success: false,
                batchesCreated: 0,
                totalContacts: 0,
                batches: [],
                errors: ['Campaign is already running'],
                message: 'Campaign is already in progress',
            };
        }

        // Get contacts that are in queue or failed (retryable)
        const contacts = await getCampaignContacts(campaignId);
        const maxRetries = 5; // TODO: Get from config
        const pendingContacts = contacts.filter((c) => {
            if (c.call_status === CampaignContactCallStatus.ADDED_IN_QUEUE) return true;
            if (c.call_status === CampaignContactCallStatus.FAILED && (c.retry_count || 0) < maxRetries) return true;
            return false;
        });

        if (pendingContacts.length === 0) {
            return {
                success: false,
                batchesCreated: 0,
                totalContacts: 0,
                batches: [],
                errors: ['No pending contacts to call'],
                message: 'All contacts have already been processed',
            };
        }

        // Use provided batch size or campaign's batch_size or default
        const effectiveBatchSize = batchSize || campaign.batch_size || 200;

        // Split contacts into batches
        const batches: Array<{
            batchId: number;
            batchNumber: number;
            contacts: CampaignContactRecord[];
        }> = [];

        const totalBatches = Math.ceil(pendingContacts.length / effectiveBatchSize);

        for (let i = 0; i < pendingContacts.length; i += effectiveBatchSize) {
            const batchContacts = pendingContacts.slice(i, i + effectiveBatchSize);
            const batchNumber = Math.floor(i / effectiveBatchSize) + 1;

            // Create batch record
            const batchId = await createBatch({
                campaign_id: campaignId,
                batch_number: batchNumber,
                status: 'not_started', // Status: not started yet (user will start manually)
                total_leads: batchContacts.length,
                processed_leads: 0,
                started_at: null,
                completed_at: null,
            });

            // Update contacts with batch_id
            const contactIds = batchContacts.map(c => c.id!);
            await updateContactsBatchId(contactIds, batchId);

            batches.push({
                batchId,
                batchNumber,
                contacts: batchContacts,
            });

            logger.info(`Created batch ${batchNumber}/${totalBatches}`, {
                batchId,
                campaignId,
                contactCount: batchContacts.length,
            });
        }

        // Batches are created but not started
        // User will manually start batches via batchStartService

        return {
            success: true,
            batchesCreated: batches.length,
            totalContacts: pendingContacts.length,
            batches: batches.map(b => ({
                batchId: b.batchId,
                batchNumber: b.batchNumber,
                contactCount: b.contacts.length,
            })),
            message: `Created ${batches.length} batches with ${pendingContacts.length} contacts`,
        };
    } catch (error: any) {
        logger.error('Error creating batches:', error);
        return {
            success: false,
            batchesCreated: 0,
            totalContacts: 0,
            batches: [],
            errors: [error.message || 'Unknown error'],
            message: 'Failed to create batches',
        };
    }
}

