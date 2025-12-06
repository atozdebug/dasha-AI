/**
 * API utility - handles all API calls to the backend
 * Uses VITE_API_URL environment variable set at build time
 */

const API_URL = import.meta.env.VITE_API_URL || 'https://smartmailer.ai/api';

// Get auth token from localStorage
function getAuthToken(): string | null {
  return localStorage.getItem('auth_token');
}

// Create headers with auth token if available
function getHeaders(includeAuth: boolean = true): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (includeAuth) {
    const token = getAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return headers;
}

export const api = {
  // Auth endpoints
  login: async (username: string, password: string) => {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Login failed');
    }
    return response.json();
  },

  register: async (username: string, email: string, password: string) => {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ username, email, password }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Registration failed');
    }
    return response.json();
  },

  // Campaign endpoints
  getCampaigns: async () => {
    const response = await fetch(`${API_URL}/campaigns`, {
      headers: getHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      throw new Error('Failed to fetch campaigns');
    }
    return response.json();
  },

  getCampaign: async (id: string | number) => {
    const response = await fetch(`${API_URL}/campaigns/${id}`, {
      headers: getHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      throw new Error('Failed to fetch campaign');
    }
    return response.json();
  },

  createCampaign: async (formData: FormData) => {
    // For FormData, we need to set headers differently
    const token = getAuthToken();
    const headers: HeadersInit = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}/campaigns/create`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      const data = await response.json();
      throw new Error(data.message || 'Failed to create campaign');
    }
    return response.json();
  },

  startCampaign: async (campaignId: number) => {
    const response = await fetch(`${API_URL}/campaigns/${campaignId}/start`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      const data = await response.json();
      throw new Error(data.message || 'Failed to start campaign');
    }
    return response.json();
  },

  deleteCampaign: async (campaignId: number) => {
    const response = await fetch(`${API_URL}/campaigns/${campaignId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      const data = await response.json();
      throw new Error(data.message || 'Failed to delete campaign');
    }
    return response.json();
  },

  // Agent endpoints
  getAgents: async () => {
    const response = await fetch(`${API_URL}/agents`, {
      headers: getHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized - Please login');
      }
      // Try to get the actual error message from the backend
      try {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || 'Failed to fetch agents');
      } catch (parseError) {
        throw new Error(`Failed to fetch agents: ${response.statusText || 'Unknown error'}`);
      }
    }
    return response.json();
  },
};

// Export default for convenience
export default api;

