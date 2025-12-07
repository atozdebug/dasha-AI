/**
 * Call Log Repository
 * Handles database operations for campaigns, contacts, and call logs
 */

import { prisma } from '../modules/config/prisma';
import { Campaign, CampaignContact, CampaignCallLog, Batch } from '@prisma/client';
import { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../types/enums';

// Re-export types or map them
export type CampaignRecord = Campaign;
export type CampaignContactRecord = CampaignContact;
export type CampaignCallLogRecord = CampaignCallLog;
export type BatchRecord = Batch;

// Re-export enums for convenience
export { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../types/enums';

/**
 * Create a new campaign
 */
export async function createCampaign(campaign: Omit<Campaign, 'id' | 'created_at'>): Promise<number> {
  // Map enum values to string if Prisma expects string (our schema uses String with default)
  // But since we defined model with String, we can pass the enum string value directly
  const newCampaign = await prisma.campaign.create({
    data: {
      name: campaign.name,
      dasha_agent_id: campaign.dasha_agent_id,
      status: campaign.status,
      total_contacts: campaign.total_contacts,
      completed_calls: campaign.completed_calls,
      batch_size: campaign.batch_size ?? null,
      simultaneous_call_limit: campaign.simultaneous_call_limit ?? null,
    },
  });

  return newCampaign.id;
}

/**
 * Update campaign
 */
export async function updateCampaign(
  campaignId: number,
  updates: Partial<Omit<Campaign, 'id' | 'created_at'>>
): Promise<void> {
  await prisma.campaign.update({
    where: { id: campaignId },
    data: updates,
  });
}

/**
 * Get campaign by ID
 */
export async function getCampaign(campaignId: number): Promise<CampaignRecord | null> {
  return prisma.campaign.findUnique({
    where: { id: campaignId },
  });
}

/**
 * Get campaign by name (for lookup)
 */
export async function getCampaignByName(name: string): Promise<CampaignRecord | null> {
  return prisma.campaign.findFirst({
    where: { name },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * Get all campaigns
 */
export async function getAllCampaigns(limit: number = 50): Promise<(CampaignRecord & { batch_count: number })[]> {
  const campaigns = await prisma.campaign.findMany({
    orderBy: { created_at: 'desc' },
    take: limit,
    include: {
      _count: {
        select: {
          batches: true,
        },
      },
    },
  });

  // Map to include batch_count and remove _count
  return campaigns.map(({ _count, ...campaign }) => ({
    ...campaign,
    batch_count: _count.batches,
  })) as (CampaignRecord & { batch_count: number })[];
}

/**
 * Create campaign contact
 */
export async function createCampaignContact(contact: Omit<CampaignContact, 'id'>): Promise<number> {
  const newContact = await prisma.campaignContact.create({
    data: {
      campaign_id: contact.campaign_id,
      batch_id: contact.batch_id ?? null,
      name: contact.name,
      phone: contact.phone,
      metadata: contact.metadata,
      call_status: contact.call_status,
      retry_count: contact.retry_count,
      last_attempt_at: contact.last_attempt_at,
    },
  });

  return newContact.id;
}

/**
 * Create multiple campaign contacts in batch
 */
export async function createCampaignContactsBatch(contacts: Omit<CampaignContact, 'id'>[]): Promise<void> {
  if (contacts.length === 0) return;

  await prisma.campaignContact.createMany({
    data: contacts,
  });
}

/**
 * Update campaign contact
 */
export async function updateCampaignContact(
  contactId: number,
  updates: Partial<Omit<CampaignContact, 'id' | 'campaign_id' | 'phone'>>
): Promise<void> {
  await prisma.campaignContact.update({
    where: { id: contactId },
    data: updates,
  });
}

/**
 * Get contacts for a campaign
 */
export async function getCampaignContacts(campaignId: number): Promise<CampaignContactRecord[]> {
  return prisma.campaignContact.findMany({
    where: { campaign_id: campaignId },
    orderBy: { id: 'asc' },
  });
}

/**
 * Create call log entry
 */
export async function createCallLog(callLog: Omit<CampaignCallLog, 'id' | 'timestamp'>): Promise<number> {
  const newLog = await prisma.campaignCallLog.create({
    data: {
      campaign_id: callLog.campaign_id,
      contact_id: callLog.contact_id,
      call_id: callLog.call_id,
      status: callLog.status,
      duration_seconds: callLog.duration_seconds,
      error_message: callLog.error_message,
      inspector_url: callLog.inspector_url,
      recording_url: callLog.recording_url,
      started_at: callLog.started_at || null,
      finished_at: callLog.finished_at || null,
      transcript: callLog.transcript || null,
      transcript_available: callLog.transcript_available || false,
    },
  });

  return newLog.id;
}

/**
 * Create multiple call logs in batch
 */
export async function createCallLogsBatch(callLogs: Omit<CampaignCallLog, 'id'>[]): Promise<void> {
  if (callLogs.length === 0) return;

  await prisma.campaignCallLog.createMany({
    data: callLogs,
  });
}

/**
 * Get call logs for a campaign
 */
export async function getCallLogsForCampaign(campaignId: number, limit: number = 100): Promise<(CampaignCallLogRecord & {
  contact?: {
    phone: string;
    call_status: string;
    batch_id: number | null;
    batch?: {
      batch_number: number;
    } | null;
  }
})[]> {
  return prisma.campaignCallLog.findMany({
    where: { campaign_id: campaignId },
    include: {
      contact: {
        select: {
          phone: true,
          call_status: true,
          batch_id: true,
          batch: {
            select: {
              batch_number: true,
            },
          },
        },
      },
    },
    orderBy: { timestamp: 'desc' },
    take: limit,
  });
}

/**
 * Get call logs for a contact
 */
export async function getCallLogsForContact(contactId: number): Promise<CampaignCallLogRecord[]> {
  return prisma.campaignCallLog.findMany({
    where: { contact_id: contactId },
    orderBy: { timestamp: 'desc' },
  });
}

/**
 * Get call statistics
 */
export async function getCallStatistics(): Promise<{
  totalCampaigns: number;
  totalContacts: number;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
}> {
  const totalCampaigns = await prisma.campaign.count();

  const campaignStats = await prisma.campaign.aggregate({
    _sum: {
      total_contacts: true,
      completed_calls: true,
    },
  });

  const callLogStats = await prisma.campaignCallLog.aggregate({
    _count: {
      _all: true,
    },
  });

  const successfulCalls = await prisma.campaignCallLog.count({
    where: { status: CallLogStatus.CONNECTED },
  });

  const failedCalls = await prisma.campaignCallLog.count({
    where: { status: CallLogStatus.FAILED },
  });

  return {
    totalCampaigns,
    totalContacts: campaignStats._sum.total_contacts || 0,
    totalCalls: callLogStats._count._all || 0,
    successfulCalls,
    failedCalls,
  };
}

/**
 * Get campaign with contacts and logs
 */
export async function getCampaignDetails(campaignId: number): Promise<{
  campaign: CampaignRecord | null;
  contacts: CampaignContactRecord[];
  callLogs: CampaignCallLogRecord[];
}> {
  // We can use prisma.campaign.findUnique with include, but to keep signature same as before:
  const campaign = await getCampaign(campaignId);
  const contacts = campaign ? await getCampaignContacts(campaignId) : [];
  const callLogs = campaign ? await getCallLogsForCampaign(campaignId) : [];

  return {
    campaign,
    contacts,
    callLogs,
  };
}

/**
 * Get call log by call_id (from Dasha)
 */
export async function getCallLogByCallId(callId: string): Promise<CampaignCallLogRecord | null> {
  return prisma.campaignCallLog.findFirst({
    where: { call_id: callId },
    orderBy: { timestamp: 'desc' },
  });
}

/**
 * Update call log status
 */
export async function updateCallLog(
  callLogId: number,
  updates: Partial<Omit<CampaignCallLog, 'id' | 'campaign_id' | 'contact_id' | 'call_id'>>
): Promise<void> {
  await prisma.campaignCallLog.update({
    where: { id: callLogId },
    data: updates,
  });
}

/**
 * Update call log by call_id
 */
export async function updateCallLogByCallId(
  callId: string,
  updates: Partial<Omit<CampaignCallLog, 'id' | 'campaign_id' | 'contact_id' | 'call_id'>>
): Promise<void> {
  // Since call_id is not unique in DB (though practically it is), findFirst then update
  // Or updateMany if we want to update all matches (should be one)
  await prisma.campaignCallLog.updateMany({
    where: { call_id: callId },
    data: updates,
  });
}

/**
 * Delete a campaign (cascade deletes contacts and logs)
 */
export async function deleteCampaign(campaignId: number): Promise<void> {
  await prisma.campaign.delete({
    where: { id: campaignId },
  });
}

/**
 * Batch Repository Functions
 */

/**
 * Create a new batch
 */
export async function createBatch(batch: Omit<Batch, 'id' | 'created_at'>): Promise<number> {
  const newBatch = await prisma.batch.create({
    data: {
      campaign_id: batch.campaign_id,
      batch_number: batch.batch_number,
      status: batch.status,
      total_leads: batch.total_leads,
      processed_leads: batch.processed_leads || 0,
      started_at: batch.started_at || null,
      completed_at: batch.completed_at || null,
    },
  });
  return newBatch.id;
}

/**
 * Update batch
 */
export async function updateBatch(
  batchId: number,
  updates: Partial<Omit<Batch, 'id' | 'campaign_id' | 'created_at'>>
): Promise<void> {
  await prisma.batch.update({
    where: { id: batchId },
    data: updates,
  });
}

/**
 * Get batch by ID
 */
export async function getBatch(batchId: number): Promise<BatchRecord | null> {
  return prisma.batch.findUnique({
    where: { id: batchId },
  });
}

/**
 * Get batches for a campaign
 */
export async function getBatchesForCampaign(campaignId: number): Promise<BatchRecord[]> {
  return prisma.batch.findMany({
    where: { campaign_id: campaignId },
    orderBy: { batch_number: 'asc' },
  });
}

/**
 * Update contact batch_id
 */
export async function updateContactBatchId(contactId: number, batchId: number | null): Promise<void> {
  await prisma.campaignContact.update({
    where: { id: contactId },
    data: { batch_id: batchId },
  });
}

/**
 * Update multiple contacts' batch_id
 */
export async function updateContactsBatchId(contactIds: number[], batchId: number | null): Promise<void> {
  await prisma.campaignContact.updateMany({
    where: { id: { in: contactIds } },
    data: { batch_id: batchId },
  });
}

/**
 * Get contacts for a specific batch
 */
export async function getContactsForBatch(batchId: number): Promise<CampaignContactRecord[]> {
  return prisma.campaignContact.findMany({
    where: { batch_id: batchId },
    orderBy: { id: 'asc' },
  });
}

/**
 * Get call logs for contacts in a batch (with contact and batch info)
 */
export async function getCallLogsForBatch(batchId: number): Promise<(CampaignCallLogRecord & {
  contact?: {
    phone: string;
    call_status: string;
    batch_id: number | null;
    batch?: {
      batch_number: number;
    } | null;
  }
})[]> {
  // First get all contact IDs in this batch
  const contacts = await prisma.campaignContact.findMany({
    where: { batch_id: batchId },
    select: { id: true },
  });

  const contactIds = contacts.map(c => c.id);

  if (contactIds.length === 0) {
    return [];
  }

  // Get call logs for these contacts with contact and batch info
  return prisma.campaignCallLog.findMany({
    where: { contact_id: { in: contactIds } },
    include: {
      contact: {
        select: {
          phone: true,
          call_status: true,
          batch_id: true,
          batch: {
            select: {
              batch_number: true,
            },
          },
        },
      },
    },
    orderBy: { timestamp: 'desc' },
  });
}
