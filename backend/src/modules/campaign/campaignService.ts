/**
 * Campaign Service
 * Orchestrates batch calling using blackbox-cli patterns
 */

import { processCSV } from '../../utils/csvProcessor';
import { processBatchCalls, BatchCallOptions, CallResult } from '../../utils/batchService';
import { config } from '../../config/env';
import { logger } from '../config/logger';
import {
  createCampaign,
  updateCampaign,
  createCampaignContactsBatch,
  createCallLogsBatch,
  updateCampaignContact,
  getCampaignContacts,
  CampaignRecord,
  CampaignContactRecord,
  CampaignCallLogRecord,
} from '../../database/callLogRepository';
import { CampaignStatus, CampaignContactCallStatus, CallLogStatus } from '../../types/enums';

export interface CampaignRequest {
  name?: string; // Campaign name
  agentId?: string; // Dasha agent ID
  leads?: Array<{
    endpoint: string;
    name?: string;
    priority?: number;
    deadline?: string;
    timezone?: string;
    [key: string]: any;
  }>;
  csvData?: string | Buffer;
}

export interface CampaignResponse {
  success: boolean;
  campaignId?: string;
  totalCalls: number;
  initiated: number;
  failed: number;
  errors?: string[];
  message?: string;
}

/**
 * Generate campaign name (if not provided)
 */
function generateCampaignName(): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  return `Campaign ${timestamp}`;
}

/**
 * Start bulk campaign
 */
export async function startBulkCampaign(
  request: CampaignRequest
): Promise<CampaignResponse> {
  try {
    const campaignName = request.name || generateCampaignName();
    // The apiKey is in config.dasha.apiKey, but agentId is not in the global config currently.
    // It seems agentId was expected to be in config but isn't in the current env.ts
    // We should either add it to env.ts or expect it in the request.
    // For now, let's assume it must be in the request or we fail.
    const agentId = request.agentId;

    if (!agentId) {
      return {
        success: false,
        totalCalls: 0,
        initiated: 0,
        failed: 0,
        errors: ['Agent ID is required. Please select an agent.'],
        message: 'Agent ID not provided',
      };
    }

    logger.info(`Starting campaign: ${campaignName} with agent: ${agentId}`);

    // Process CSV or use provided leads
    let validRows;
    let invalidRows;

    if (request.csvData) {
      // Process uploaded CSV
      const processed = await processCSV(request.csvData);
      validRows = processed.valid;
      invalidRows = processed.invalid;
    } else if (request.leads && request.leads.length > 0) {
      // Use provided leads array (validate them)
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
        totalCalls: 0,
        initiated: 0,
        failed: 0,
        errors: ['No leads or CSV data provided'],
        message: 'Please provide either CSV file or leads array',
      };
    }

    // Log invalid rows
    if (invalidRows.length > 0) {
      logger.warn(`Found ${invalidRows.length} invalid rows (will be skipped)`);
    }

    if (validRows.length === 0) {
      return {
        success: false,
        totalCalls: invalidRows.length,
        initiated: 0,
        failed: invalidRows.length,
        errors: invalidRows.map((r) => r.error_message || 'Invalid row'),
        message: 'No valid leads found',
      };
    }

    const batchOptions: BatchCallOptions = {
      agentId,
      apiKey: config.dasha.apiKey,
      apiUrl: 'https://blackbox.dasha.ai',
    };

    // Create campaign record in database
    const campaignRecord: Omit<CampaignRecord, 'id' | 'created_at'> = {
      name: campaignName,
      dasha_agent_id: agentId,
      status: CampaignStatus.RUNNING,
      total_contacts: validRows.length + invalidRows.length,
      completed_calls: 0,
      batch_size: null, // Not set in old startBulkCampaign flow
      simultaneous_call_limit: null, // Not set in old startBulkCampaign flow
    };
    const campaignDbId = await createCampaign(campaignRecord);

    // Create campaign contacts in database
    const contacts: Omit<CampaignContactRecord, 'id'>[] = validRows.map((row) => ({
      campaign_id: campaignDbId,
      batch_id: null, // Old flow doesn't use batches
      name: row.name || null,
      phone: row.endpoint,
      metadata: Object.keys(row).filter(k => !['endpoint', 'name', 'valid', 'error_message'].includes(k)).length > 0
        ? JSON.stringify(Object.fromEntries(Object.entries(row).filter(([k]) => !['endpoint', 'name', 'valid', 'error_message'].includes(k))))
        : null,
      call_status: CampaignContactCallStatus.ADDED_IN_QUEUE, // Updated to new status
      retry_count: 0,
      last_attempt_at: null,
    }));

    // Add invalid rows as contacts with failed status
    invalidRows.forEach((row) => {
      contacts.push({
        campaign_id: campaignDbId,
        batch_id: null, // Invalid rows don't get assigned to batches
        name: row.name || null,
        phone: row.endpoint || 'unknown',
        metadata: null,
        call_status: CampaignContactCallStatus.FAILED,
        retry_count: 0,
        last_attempt_at: null,
      });
    });

    // Save all contacts in batch
    await createCampaignContactsBatch(contacts);

    // Fetch saved contacts with actual IDs from database
    const savedContacts = await getCampaignContacts(campaignDbId);

    // Process batch calls
    logger.info(`Processing ${validRows.length} valid calls`);
    const { results, summary } = await processBatchCalls(validRows, batchOptions);

    // Map results to contacts and create call logs
    // Note: Contacts array has validRows first, then invalidRows
    // Results array only has validRows, so we map by index in the first part of savedContacts
    const mappedCallLogs: Omit<CampaignCallLogRecord, 'id'>[] = [];

    // Create a map of phone to contact for easier lookup
    const phoneToContactMap = new Map<string, CampaignContactRecord>();
    savedContacts.forEach((contact) => {
      phoneToContactMap.set(contact.phone, contact);
    });

    // Process results and update contacts
    for (const result of results) {
      // Find contact by phone number
      const contact = phoneToContactMap.get(result.endpoint);

      if (contact) {
        const callLog: Omit<CampaignCallLogRecord, 'id'> = {
          campaign_id: campaignDbId,
          contact_id: contact.id!,
          call_id: null,
          status: result.success ? CallLogStatus.INITIATED : CallLogStatus.FAILED,
          duration_seconds: 0,
          error_message: result.error || null,
          inspector_url: null,
          recording_url: null,
          timestamp: new Date(),
          started_at: null, // Will be updated from webhook
          finished_at: null, // Will be updated from webhook
          transcript: null,
          transcript_available: false,
        };
        mappedCallLogs.push(callLog);

        // Update contact status
        await updateCampaignContact(contact.id!, {
          call_status: result.success ? CampaignContactCallStatus.QUEUED_IN_DASHA : CampaignContactCallStatus.FAILED,
          retry_count: result.attempt || 1,
          last_attempt_at: new Date(),
        });
      }
    }

    // Save all call logs in batch
    if (mappedCallLogs.length > 0) {
      await createCallLogsBatch(mappedCallLogs);
    }

    // Combine with invalid rows in failed count
    const totalFailed = summary.failed + invalidRows.length;

    // Update campaign in database
    await updateCampaign(campaignDbId, {
      status: summary.successful > 0 ? CampaignStatus.COMPLETED : CampaignStatus.FAILED,
      completed_calls: summary.successful,
    });

    // Collect all error messages
    const allErrors: string[] = [];

    // Add errors from invalid CSV rows
    if (invalidRows.length > 0) {
      invalidRows.forEach((row) => {
        if (row.error_message) {
          allErrors.push(`CSV validation: ${row.error_message}`);
        }
      });
    }

    // Add errors from failed API calls
    const failedCalls = results.filter((r) => !r.success);
    if (failedCalls.length > 0) {
      failedCalls.forEach((call) => {
        if (call.error) {
          allErrors.push(`${call.endpoint}: ${call.error}`);
        } else {
          allErrors.push(`${call.endpoint}: Call failed (unknown error)`);
        }
      });
    }

    logger.info(`Campaign ${campaignName} (ID: ${campaignDbId}) completed:`, {
      total: validRows.length + invalidRows.length,
      initiated: summary.successful,
      failed: totalFailed,
      errors: allErrors.length,
    });

    return {
      success: summary.successful > 0,
      campaignId: String(campaignDbId), // Return database ID as campaignId
      totalCalls: validRows.length + invalidRows.length,
      initiated: summary.successful,
      failed: totalFailed,
      errors: allErrors.length > 0 ? allErrors.slice(0, 10) : undefined, // Show up to 10 errors
      message: `Campaign started: ${summary.successful} calls initiated, ${totalFailed} failed`,
    };
  } catch (error: any) {
    logger.error('Campaign start failed:', error);
    return {
      success: false,
      totalCalls: 0,
      initiated: 0,
      failed: 0,
      errors: [error.message || 'Unknown error'],
      message: 'Failed to start campaign',
    };
  }
}

/**
 * Start single test call
 */
export async function startSingleCall(endpoint: string, name?: string): Promise<CampaignResponse> {
  return startBulkCampaign({
    leads: [
      {
        endpoint,
        name,
      },
    ],
  });
}

