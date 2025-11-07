/**
 * Batch Call Service
 * Handles batch processing of calls using Dasha API
 * Ported/adopted from blackbox-cli patterns
 */

import axios from 'axios';
import pLimit from 'p-limit';
import { config } from '../modules/config/envConfig';
import { logger } from '../modules/config/logger';
import { ProcessedRow } from './csvProcessor';

export interface CallResult {
  success: boolean;
  callId?: string;
  endpoint: string;
  error?: string;
  attempt: number;
}

export interface BatchCallOptions {
  agentId: string;
  apiKey: string;
  apiUrl?: string;
}

/**
 * Create bulk calls via Dasha API
 * Uses the /api/v1/calls/bulk endpoint for immediate calls
 * Reference: bulk-endpoint.md documentation
 * 
 * API format per documentation:
 * - POST /api/v1/calls/bulk?agentId={agentId}
 * - Body: Array of CallEnqueueRequestDto objects
 * - For immediate calls: priority = 0 (highest urgency)
 */
async function createBulkCalls(
  rows: ProcessedRow[],
  options: BatchCallOptions
): Promise<CallResult[]> {
  const apiUrl = options.apiUrl || 'https://blackbox.dasha.ai';

  // Prepare call configurations array per documentation
  // Each call is a CallEnqueueRequestDto object
  const callConfigs = rows.map((row) => {
    // Build additionalData with name and other metadata
    const additionalData: Record<string, any> = {};

    // Add name to additionalData if provided
    if (row.name) {
      additionalData.name = row.name;
    }

    // Add other metadata fields to additionalData (excluding system fields)
    // ProcessedRow has: phone, name, endpoint (for API), and metadata fields
    Object.entries(row).forEach(([key, value]) => {
      if (!['endpoint', 'phone', 'priority', 'deadline', 'timezone', 'name', 'valid', 'error_message'].includes(key)) {
        additionalData[key] = value;
      }
    });

    // Build call configuration per CallEnqueueRequestDto schema
    const callConfig: {
      endpoint: string;
      priority: number;
      callDeadline: string;
      timezone?: string;
      additionalData?: Record<string, any>;
    } = {
      endpoint: row.endpoint,
      priority: 0, // Priority 0 for immediate calls (highest urgency)
      callDeadline: (() => {
        // Set deadline to 1 day from now in UTC
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + 1);
        // Ensure UTC format
        return deadline.toISOString();
      })(),
    };

    // Add timezone if provided (omit if not provided)
    if (row.timezone) {
      callConfig.timezone = row.timezone;
    }

    // Add additionalData if it has any properties
    if (Object.keys(additionalData).length > 0) {
      callConfig.additionalData = additionalData;
    }
    // If no additionalData, omit the field (don't set to null)

    return callConfig;
  });

  try {
    // Per documentation: agentId as query parameter, body is array of call configs
    const response = await axios.post(
      `${apiUrl}/api/v1/calls/bulk`,
      callConfigs, // Body is array of CallEnqueueRequestDto
      {
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        params: {
          agentId: options.agentId, // agentId as query parameter
        },
      }
    );

    // Map response to CallResult array
    // Response format per documentation: array of CallEnqueueResponseDto objects
    const responseData = Array.isArray(response.data) ? response.data : [];

    const results: CallResult[] = rows.map((row, index) => {
      const callResponse = responseData[index];

      // Per documentation, CallEnqueueResponseDto has: callId, status, endpoint, etc.
      if (callResponse && callResponse.callId) {
        return {
          success: true,
          callId: callResponse.callId,
          endpoint: row.endpoint,
          attempt: 1,
        };
      } else {
        // Extract error from response if available
        const errorMsg = callResponse?.detail || callResponse?.error || 'Call not scheduled in response';
        return {
          success: false,
          endpoint: row.endpoint,
          error: errorMsg,
          attempt: 1,
        };
      }
    });

    return results;
  } catch (error: any) {
    let errorMessage = 'Unknown error';
    const statusCode = error.response?.status;

    // Try to get detailed error message
    if (error.response?.data) {
      if (typeof error.response.data === 'string') {
        errorMessage = error.response.data;
      } else if (error.response.data.message) {
        errorMessage = error.response.data.message;
      } else if (error.response.data.error) {
        errorMessage = error.response.data.error;
      } else {
        errorMessage = JSON.stringify(error.response.data);
      }
    } else if (error.message) {
      errorMessage = error.message;
    }

    // Create descriptive error message
    const fullError = statusCode
      ? `HTTP ${statusCode}: ${errorMessage}`
      : errorMessage;

    logger.error(`Bulk call failed:`, {
      statusCode,
      error: errorMessage,
      fullError: error.message,
      callsCount: rows.length,
    });

    // Return failed results for all calls
    return rows.map((row) => ({
      success: false,
      endpoint: row.endpoint,
      error: fullError,
      attempt: 1,
    }));
  }
}

/**
 * Get default deadline (24 hours from now)
 * Note: Not used for immediate calls (priority 0), but kept for backward compatibility
 */
function getDefaultDeadline(): string {
  const deadline = new Date();
  deadline.setHours(
    deadline.getHours() + config.campaign.defaultDeadlineHours
  );
  return deadline.toISOString();
}

/**
 * Process batch of calls with retry logic
 * Uses bulk endpoint for efficiency
 */
async function processBatchWithRetry(
  rows: ProcessedRow[],
  options: BatchCallOptions,
  maxRetries: number = config.campaign.maxRetries
): Promise<CallResult[]> {
  let lastResults: CallResult[] | null = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const results = await createBulkCalls(rows, options);

    // Set attempt number
    results.forEach((r) => {
      r.attempt = attempt;
    });

    // Check if all succeeded
    const allSucceeded = results.every((r) => r.success);
    if (allSucceeded) {
      return results;
    }

    lastResults = results;

    // If retryable error and not last attempt, wait before retry
    if (attempt <= maxRetries) {
      const delay = config.campaign.retryDelayMs * attempt; // Exponential backoff
      await new Promise((resolve) => setTimeout(resolve, delay));

      // Only retry failed calls
      const failedRows = rows.filter((row, index) => !results[index].success);
      if (failedRows.length === 0) {
        break;
      }
      rows = failedRows;
    }
  }

  return lastResults || rows.map((row) => ({
    success: false,
    endpoint: row.endpoint,
    error: 'Max retries exceeded',
    attempt: maxRetries + 1,
  }));
}

/**
 * Process batch of calls using Dasha bulk API
 * Uses /api/v1/calls/bulk endpoint for efficient batch processing
 */
export async function processBatchCalls(
  rows: ProcessedRow[],
  options: BatchCallOptions
): Promise<{
  results: CallResult[];
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
}> {
  const batchSize = config.campaign.batchSize;
  const batchDelay = config.campaign.batchDelayMs;

  const results: CallResult[] = [];
  let processedCount = 0;

  // Process in batches using bulk endpoint
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const batchNumber = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(rows.length / batchSize);

    logger.info(`Processing batch ${batchNumber}/${totalBatches} (${batch.length} calls) via bulk API`);

    // Use bulk endpoint for the batch
    const batchResults = await processBatchWithRetry(batch, options);
    results.push(...batchResults);
    processedCount += batch.length;

    logger.info(`Progress: ${processedCount}/${rows.length} calls processed`);

    // Delay between batches (except for last batch)
    if (i + batchSize < rows.length) {
      await new Promise((resolve) => setTimeout(resolve, batchDelay));
    }
  }

  const successful = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;

  return {
    results,
    summary: {
      total: results.length,
      successful,
      failed,
    },
  };
}

