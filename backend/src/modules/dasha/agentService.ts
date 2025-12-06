/**
 * Dasha Agent Service
 * Fetches agents from Dasha API
 */

import axios from 'axios';
import { config } from '../../config/env';
import { logger } from '../config/logger';

export interface DashaAgent {
  id: string;
  name: string;
  description?: string;
  status?: string;
}

/**
 * Fetch all agents from Dasha API
 */
export async function fetchAgents(): Promise<DashaAgent[]> {
  try {
    // Log API key status (masked for security)
    const apiKeyMasked = config.dasha.apiKey
      ? `${config.dasha.apiKey.substring(0, 8)}...${config.dasha.apiKey.substring(config.dasha.apiKey.length - 4)}`
      : 'NOT SET';
    logger.info(`Fetching agents from Dasha API. API Key: ${apiKeyMasked}`);

    if (!config.dasha.apiKey || config.dasha.apiKey.trim() === '') {
      throw new Error('DASHA_API_KEY is not set or is empty');
    }

    const apiUrl = 'https://blackbox.dasha.ai';
    const url = `${apiUrl}/api/v1/agents`;

    logger.debug(`Making request to: ${url}`);

    const response = await axios.get(url, {
      headers: {
        Authorization: `Bearer ${config.dasha.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 10000, // 10 second timeout
    });

    logger.debug('Dasha API response status:', response.status);
    logger.debug('Dasha API response data:', JSON.stringify(response.data, null, 2));

    // Map Dasha API response to our format
    // Response structure can vary: array, { data: [] }, { agents: [] }, etc.
    let agentsData: any[] = [];

    if (Array.isArray(response.data)) {
      agentsData = response.data;
    } else if (response.data?.data && Array.isArray(response.data.data)) {
      agentsData = response.data.data;
    } else if (response.data?.agents && Array.isArray(response.data.agents)) {
      agentsData = response.data.agents;
    } else if (response.data?.items && Array.isArray(response.data.items)) {
      agentsData = response.data.items;
    } else {
      logger.warn('Unexpected response structure from Dasha API:', response.data);
      agentsData = [];
    }

    const agents: DashaAgent[] = agentsData.map((agent: any) => ({
      id: agent.agentId || agent.id || agent.uuid || agent.agent_id,
      name: agent.name || agent.agentName || `Agent ${agent.agentId || agent.id || agent.uuid || 'Unknown'}`,
      description: agent.description,
      status: agent.status,
    }));

    logger.info(`Successfully fetched ${agents.length} agents from Dasha`);

    if (agents.length === 0) {
      logger.warn('No agents found in Dasha account. Please check if you have created any agents.');
    }

    return agents;
  } catch (error: any) {
    logger.error('Error fetching agents from Dasha:', {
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
      throw new Error('Dasha API endpoint not found. Please check the API URL.');
    }
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      throw new Error('Cannot connect to Dasha API. Please check your internet connection.');
    }

    const errorMessage = error.response?.data?.message || error.message || 'Unknown error';
    throw new Error(`Failed to fetch agents: ${errorMessage}`);
  }
}

/**
 * Get single agent by ID
 */
export async function getAgent(agentId: string): Promise<DashaAgent | null> {
  try {
    const agents = await fetchAgents();
    return agents.find((a) => a.id === agentId) || null;
  } catch (error: any) {
    logger.error(`Error getting agent ${agentId}:`, error);
    return null;
  }
}

