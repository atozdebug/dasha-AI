/**
 * Dasha Concurrency Service
 * Fetches concurrency limits and active call counts from Dasha API
 * 
 * API Endpoint: GET /api/v1/misc/concurrency
 * Reference: Dasha BlackBox Documentation
 */

import axios from 'axios';
import { config } from '../../config/env';
import { logger } from '../config/logger';

export interface ConcurrencyInfo {
  /** Maximum concurrent calls allowed */
  limit: number;
  /** Current number of active calls */
  active: number;
  /** Available capacity (limit - active) */
  available: number;
  /** Whether we can make more calls (available > 0) */
  canMakeCalls: boolean;
}

/**
 * Fetch concurrency information from Dasha API
 * 
 * @returns Concurrency information including limit, active calls, and available capacity
 * @throws Error if API call fails
 */
export async function getConcurrencyInfo(): Promise<ConcurrencyInfo> {
  try {
    const apiUrl = 'https://blackbox.dasha.ai';
    const url = `${apiUrl}/api/v1/misc/concurrency`;

    logger.debug(`Fetching concurrency info from: ${url}`);

    const response = await axios.get(url, {
      headers: {
        Authorization: `Bearer ${config.dasha.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 10000, // 10 second timeout
    });

    logger.debug('Concurrency API response:', JSON.stringify(response.data, null, 2));

    // Parse response - structure may vary, handle different formats
    let limit = 0;
    let active = 0;

    if (typeof response.data === 'object' && response.data !== null) {
      // Try different possible field names
      limit = 
        response.data.limit || 
        response.data.maxConcurrency || 
        response.data.maxConcurrent || 
        response.data.concurrencyLimit ||
        response.data.maxCalls ||
        0;

      active = 
        response.data.active || 
        response.data.activeCalls || 
        response.data.currentCalls ||
        response.data.running ||
        0;
    }

    const available = Math.max(0, limit - active);
    const canMakeCalls = available > 0;

    const concurrencyInfo: ConcurrencyInfo = {
      limit,
      active,
      available,
      canMakeCalls,
    };

    logger.info('Concurrency info fetched', {
      limit,
      active,
      available,
      canMakeCalls,
    });

    return concurrencyInfo;
  } catch (error: any) {
    logger.error('Error fetching concurrency info:', {
      message: error.message,
      status: error.response?.status,
      statusText: error.response?.statusText,
      data: error.response?.data,
      url: error.config?.url,
    });

    if (error.response?.status === 401) {
      throw new Error('Invalid Dasha API key. Please check your DASHA_API_KEY in the .env file.');
    }
    if (error.response?.status === 403) {
      throw new Error('Access denied. Check API key permissions or account access.');
    }
    if (error.response?.status === 404) {
      throw new Error('Concurrency API endpoint not found. Please check the API URL.');
    }
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      throw new Error('Cannot connect to Dasha API. Please check your internet connection.');
    }

    const errorMessage = error.response?.data?.message || error.message || 'Unknown error';
    throw new Error(`Failed to fetch concurrency info: ${errorMessage}`);
  }
}

/**
 * Check if we can make a specific number of calls
 * 
 * @param requestedCalls Number of calls we want to make
 * @returns True if we have capacity for the requested number of calls
 */
export async function canMakeCalls(requestedCalls: number): Promise<boolean> {
  try {
    const info = await getConcurrencyInfo();
    return info.available >= requestedCalls;
  } catch (error: any) {
    logger.error('Error checking call capacity:', error);
    // On error, assume we can't make calls to be safe
    return false;
  }
}

/**
 * Get available capacity (how many calls we can make right now)
 * 
 * @returns Number of calls we can make (0 if none available or on error)
 */
export async function getAvailableCapacity(): Promise<number> {
  try {
    const info = await getConcurrencyInfo();
    return info.available;
  } catch (error: any) {
    logger.error('Error getting available capacity:', error);
    // On error, return 0 to be safe
    return 0;
  }
}

