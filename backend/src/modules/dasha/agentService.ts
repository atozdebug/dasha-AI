/**
 * Dasha Agent Service
 * Fetches agents from Dasha API
 */

import axios from 'axios';
import { config } from '../config/envConfig';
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
    const apiUrl = 'https://blackbox.dasha.ai';
    const response = await axios.get(
      `${apiUrl}/api/v1/agents`,
      {
        headers: {
          Authorization: `Bearer ${config.dasha.apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    // Map Dasha API response to our format
    // Response structure: { agentId: "uuid", name: "Agent Name", ... }
    const agentsData = Array.isArray(response.data)
      ? response.data
      : (response.data.data || []);

    const agents: DashaAgent[] = agentsData.map((agent: any) => ({
      id: agent.agentId || agent.id || agent.uuid, // Use agentId from response
      name: agent.name || `Agent ${agent.agentId || agent.id}`,
      description: agent.description,
      status: agent.status,
    }));

    logger.info(`Fetched ${agents.length} agents from Dasha`);
    return agents;
  } catch (error: any) {
    logger.error('Error fetching agents:', error);

    if (error.response?.status === 401) {
      throw new Error('Invalid Dasha API key');
    }
    if (error.response?.status === 403) {
      throw new Error('Access denied. Check API key permissions');
    }

    throw new Error(`Failed to fetch agents: ${error.message || 'Unknown error'}`);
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

