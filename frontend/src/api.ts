/**
 * API utility - handles all API calls to the backend
 * Uses VITE_API_URL environment variable set at build time
 */

const API_URL = import.meta.env.VITE_API_URL || 'https://smartmailer.ai/api';

export const api = {
  // Campaign endpoints
  getCampaigns: async () => {
    const response = await fetch(`${API_URL}/campaigns`);
    if (!response.ok) throw new Error('Failed to fetch campaigns');
    return response.json();
  },

  getCampaign: async (id: string | number) => {
    const response = await fetch(`${API_URL}/campaigns/${id}`);
    if (!response.ok) throw new Error('Failed to fetch campaign');
    return response.json();
  },

  createCampaign: async (formData: FormData) => {
    const response = await fetch(`${API_URL}/campaigns/create`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to create campaign');
    }
    return response.json();
  },

  startCampaign: async (campaignId: number) => {
    const response = await fetch(`${API_URL}/campaigns/${campaignId}/start`, {
      method: 'POST',
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to start campaign');
    }
    return response.json();
  },

  deleteCampaign: async (campaignId: number) => {
    const response = await fetch(`${API_URL}/campaigns/${campaignId}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to delete campaign');
    }
    return response.json();
  },

  // Agent endpoints
  getAgents: async () => {
    const response = await fetch(`${API_URL}/agents`);
    if (!response.ok) throw new Error('Failed to fetch agents');
    return response.json();
  },
};

// Export default for convenience
export default api;

