/**
 * Agents Context
 * Manages agents data and provides agents methods
 * Fetches agents once when authenticated and caches them
 * Automatically fetches fresh data on page refresh (React remounts)
 */

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../api';

interface Agent {
  id: string;
  name: string;
  description?: string;
}

interface AgentsContextType {
  agents: Agent[];
  agentMap: Record<string, string>; // Map of agent ID to name for quick lookup
  isLoading: boolean;
  error: string | null;
}

const AgentsContext = createContext<AgentsContextType | undefined>(undefined);

export function AgentsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentMap, setAgentMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch agents when user is authenticated
  // On page refresh, React remounts everything, so this will fetch fresh data
  useEffect(() => {
    if (isAuthenticated) {
      const fetchAgents = async () => {
        setIsLoading(true);
        setError(null);
        try {
          const data = await api.getAgents();
          const agentsList = data.agents || [];
          setAgents(agentsList);
          
          // Create a map for quick lookup (agent ID -> agent name)
          const map: Record<string, string> = {};
          agentsList.forEach((agent: Agent) => {
            if (agent.id && agent.name) {
              map[agent.id] = agent.name;
            }
          });
          setAgentMap(map);
        } catch (err: any) {
          console.error('Error loading agents:', err);
          setError(err.message || 'Failed to load agents');
          setAgents([]);
          setAgentMap({});
        } finally {
          setIsLoading(false);
        }
      };

      fetchAgents();
    } else {
      // Clear agents when logged out
      setAgents([]);
      setAgentMap({});
      setError(null);
    }
  }, [isAuthenticated]);

  return (
    <AgentsContext.Provider
      value={{
        agents,
        agentMap,
        isLoading,
        error,
      }}
    >
      {children}
    </AgentsContext.Provider>
  );
}

export function useAgents() {
  const context = useContext(AgentsContext);
  if (context === undefined) {
    throw new Error('useAgents must be used within an AgentsProvider');
  }
  return context;
}

