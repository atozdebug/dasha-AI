/**
 * Campaign Creation Service
 * Handles campaign creation (without starting calls)
 */

import { processCSV, ProcessedRow } from '../../utils/csvProcessor';
import { config } from '../config/envConfig';
import { logger } from '../config/logger';
import {
  createCampaign,
  createCampaignContactsBatch,
  CampaignRecord,
  CampaignContactRecord,
} from '../../database/callLogRepository';

export interface CreateCampaignRequest {
  name: string;
  agentId: string;
  leads?: Array<{
    endpoint: string;
    name?: string;
    [key: string]: any;
  }>;
  csvData?: string | Buffer;
}

export interface CreateCampaignResponse {
  success: boolean;
  campaignId?: number;
  totalContacts?: number;
  errors?: string[];
  message?: string;
}

/**
 * Create a new campaign (without starting calls)
 */
export async function createCampaignOnly(
  request: CreateCampaignRequest
): Promise<CreateCampaignResponse> {
  try {
    logger.info(`Creating campaign: ${request.name} with agent: ${request.agentId}`);

    // Validate required fields
    if (!request.name || !request.agentId) {
      return {
        success: false,
        errors: ['Campaign name and agent ID are required'],
        message: 'Missing required fields',
      };
    }

    // Process CSV or use provided leads
    let validRows: ProcessedRow[];
    let invalidRows: ProcessedRow[];

    if (request.csvData) {
      const { processCSV } = await import('../../utils/csvProcessor');
      const processed = await processCSV(request.csvData);
      validRows = processed.valid;
      invalidRows = processed.invalid;
    } else if (request.leads && request.leads.length > 0) {
      const { validateCSVRows } = await import('../../utils/csvProcessor');
      // Convert leads to CSV format (phone instead of endpoint)
      const csvRows = request.leads.map((lead: any) => ({
        phone: lead.phone || lead.endpoint,
        name: lead.name,
        ...Object.fromEntries(
          Object.entries(lead).filter(
            ([key]) => !['phone', 'endpoint', 'name'].includes(key)
          )
        ),
      }));
      const processedRows = validateCSVRows(csvRows);
      validRows = processedRows.filter((r) => r.valid);
      invalidRows = processedRows.filter((r) => !r.valid);
    } else {
      return {
        success: false,
        errors: ['No contacts provided. Please upload CSV or provide leads.'],
        message: 'No contacts provided',
      };
    }

    if (validRows.length === 0 && invalidRows.length === 0) {
      return {
        success: false,
        errors: ['No valid contacts found'],
        message: 'No contacts to add',
      };
    }

    // Create campaign record in database
    const campaignRecord: CampaignRecord = {
      name: request.name,
      dasha_agent_id: request.agentId,
      status: 'pending',
      total_contacts: validRows.length + invalidRows.length,
      completed_calls: 0,
    };
    const campaignDbId = await createCampaign(campaignRecord);

    // Create campaign contacts
    const contacts: CampaignContactRecord[] = validRows.map((row) => ({
      campaign_id: campaignDbId,
      name: row.name || null,
      phone: row.endpoint,
      metadata: Object.keys(row).filter(k => !['endpoint', 'name', 'valid', 'error_message'].includes(k)).length > 0
        ? JSON.stringify(Object.fromEntries(Object.entries(row).filter(([k]) => !['endpoint', 'name', 'valid', 'error_message'].includes(k))))
        : null,
      call_status: 'pending',
      retry_count: 0,
    }));

    // Add invalid rows as contacts with failed status
    invalidRows.forEach((row) => {
      contacts.push({
        campaign_id: campaignDbId,
        name: row.name || null,
        phone: row.endpoint || 'unknown',
        metadata: null,
        call_status: 'failed',
        retry_count: 0,
      });
    });

    // Save all contacts in batch
    await createCampaignContactsBatch(contacts);

    logger.info(`Campaign ${campaignDbId} created with ${contacts.length} contacts`);

    return {
      success: true,
      campaignId: campaignDbId,
      totalContacts: contacts.length,
      errors: invalidRows.length > 0
        ? invalidRows.slice(0, 5).map((r) => r.error_message || 'Invalid row')
        : undefined,
      message: `Campaign created: ${validRows.length} valid contacts, ${invalidRows.length} invalid`,
    };
  } catch (error: any) {
    logger.error('Campaign creation failed:', error);
    return {
      success: false,
      errors: [error.message || 'Unknown error'],
      message: 'Failed to create campaign',
    };
  }
}

