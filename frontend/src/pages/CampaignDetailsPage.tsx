/**
 * Campaign Details Page
 * View detailed information about a specific campaign
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { formatDateSync } from '../utils/dateFormatter';
import { api } from '../api';
import { useCampaignBatchesPolling } from '../hooks/useBatchPolling';
import { CampaignDetailsSkeleton, BatchContactsSkeleton } from '../components/Skeleton';
import DeleteCampaignModal from '../components/DeleteCampaignModal';
import { useAgents } from '../context/AgentsContext';

interface Campaign {
  id: number;
  name: string;
  dasha_agent_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_contacts: number;
  completed_calls: number;
  created_at: string;
}

interface Contact {
  id: number;
  campaign_id: number;
  batch_id?: number | null;
  name?: string;
  phone: string;
  call_status: 'added_in_queue' | 'queued_in_dasha' | 'in_progress' | 'finished' | 'failed' | 'voicemail' | 'unavailable';
  retry_count: number;
  last_attempt_at?: string;
}

interface CallLog {
  id: number;
  campaign_id: number;
  contact_id: number;
  status: 'initiated' | 'connected' | 'failed';
  timestamp: string;
  duration_seconds: number;
  error_message?: string;
  inspector_url?: string | null;
  recording_url?: string | null;
  transcript?: string | null;
  transcript_available?: boolean;
  started_at?: string | null;
  finished_at?: string | null;
  contact?: {
    phone: string;
    call_status?: string;
    batch_id: number | null;
    batch?: {
      batch_number: number;
    } | null;
  };
}

interface Batch {
  id: number;
  campaign_id: number;
  batch_number: number;
  status: 'not_started' | 'running' | 'completed' | 'failed' | 'partially_completed';
  total_leads: number;
  processed_leads: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export default function CampaignDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  // Error state kept for backward compatibility but errors are shown via toast
  const [, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'batches' | 'contacts' | 'logs'>('batches');
  const [startingBatch, setStartingBatch] = useState<number | null>(null);
  const [startingAllBatches, setStartingAllBatches] = useState(false);
  const { agentMap } = useAgents(); // Use agents from context
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // State for expandable batches and lazy loading
  const [expandedBatches, setExpandedBatches] = useState<Set<number>>(new Set());
  const [batchContacts, setBatchContacts] = useState<Record<number, Contact[]>>({});
  const [contactLogs, setContactLogs] = useState<Record<number, CallLog[]>>({});
  const [loadingContacts, setLoadingContacts] = useState<Record<number, boolean>>({});
  const [expandedContacts, setExpandedContacts] = useState<Set<number>>(new Set());

  // Filter state
  const [filters, setFilters] = useState({
    phone: '',
    callStatus: '',
    contactStatus: '',
    startDate: '',
    endDate: '',
    minDuration: '',
    maxDuration: '',
  });

  // Transcript modal state
  const [transcriptModal, setTranscriptModal] = useState<{ logId: number; transcript: string } | null>(null);

  useEffect(() => {
    if (id) {
      loadCampaignDetails();
    }
  }, [id]);

  const loadCampaignDetails = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await api.getCampaign(id);
      setCampaign(data.campaign);
      setContacts(data.contacts || []);
      setCallLogs(data.callLogs || []);
      
      // Load batches
      try {
        const batchesData = await api.getBatches(parseInt(id));
        setBatches(batchesData.batches || []);
      } catch (err) {
        console.error('Failed to load batches:', err);
        setBatches([]);
      }

      // Agent name is loaded from context, no need to fetch here
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to load campaign';
      toast.error(errorMessage);
      setError(errorMessage);
      // Navigate back to campaigns after a short delay
      setTimeout(() => {
        navigate('/campaigns');
      }, 2000);
    } finally {
      setLoading(false);
    }
  };

  const handleStartBatch = async (batchId: number) => {
    setStartingBatch(batchId);
    try {
      const result = await api.startBatch(batchId);
      if (result.success) {
        toast.success('Batch started successfully');
        // Reload campaign details to get updated batch status
        await loadCampaignDetails();
      } else {
        const errorMessage = result.message || 'Failed to start batch';
        toast.error(errorMessage);
        setError(errorMessage);
      }
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to start batch';
      toast.error(errorMessage);
      setError(errorMessage);
    } finally {
      setStartingBatch(null);
    }
  };

  const handleStartAllBatches = async () => {
    if (!id) return;
    setStartingAllBatches(true);
    try {
      const result = await api.startAllBatches(parseInt(id));
      if (result.success) {
        toast.success('All batches started successfully');
        // Reload campaign details to get updated batch status
        await loadCampaignDetails();
      } else {
        const errorMessage = result.message || 'Failed to start all batches';
        toast.error(errorMessage);
        setError(errorMessage);
      }
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to start all batches';
      toast.error(errorMessage);
      setError(errorMessage);
    } finally {
      setStartingAllBatches(false);
    }
  };

  const handleDeleteCampaign = async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await api.deleteCampaign(parseInt(id));
      toast.success('Campaign deleted successfully');
      // Redirect to campaigns list after successful deletion
      navigate('/campaigns');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to delete campaign';
      toast.error(errorMessage);
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleExportCampaignAnalytics = async (format: 'csv' | 'json') => {
    if (!id) return;
    try {
      await api.exportCampaignAnalytics(parseInt(id), format);
      toast.success(`Campaign analytics exported as ${format.toUpperCase()}`);
    } catch (err: any) {
      toast.error(err.message || `Failed to export campaign analytics as ${format}`);
    }
  };

  const handleExportBatchAnalytics = async (batchId: number, format: 'csv' | 'json') => {
    try {
      await api.exportBatchAnalytics(batchId, format);
      toast.success(`Batch analytics exported as ${format.toUpperCase()}`);
    } catch (err: any) {
      toast.error(err.message || `Failed to export batch analytics as ${format}`);
    }
  };

  // Load contacts for a batch (lazy loading)
  const loadBatchContacts = async (batchId: number) => {
    if (batchContacts[batchId]) return; // Already loaded
    
    setLoadingContacts(prev => ({ ...prev, [batchId]: true }));
    try {
      const data = await api.getBatchContacts(batchId);
      setBatchContacts(prev => ({ ...prev, [batchId]: data.contacts || [] }));
    } catch (err: any) {
      console.error('Failed to load batch contacts:', err);
      setBatchContacts(prev => ({ ...prev, [batchId]: [] }));
    } finally {
      setLoadingContacts(prev => ({ ...prev, [batchId]: false }));
    }
  };

  // Load call logs for a contact (lazy loading)
  const loadContactLogs = async (contactId: number) => {
    if (contactLogs[contactId]) return; // Already loaded
    
    try {
      const data = await api.getContactLogs(contactId);
      setContactLogs(prev => ({ ...prev, [contactId]: data.callLogs || [] }));
    } catch (err: any) {
      console.error('Failed to load contact logs:', err);
      setContactLogs(prev => ({ ...prev, [contactId]: [] }));
    }
  };

  // Toggle batch expansion
  const toggleBatch = async (batchId: number) => {
    const newExpanded = new Set(expandedBatches);
    if (newExpanded.has(batchId)) {
      newExpanded.delete(batchId);
    } else {
      newExpanded.add(batchId);
      // Load contacts when expanding
      await loadBatchContacts(batchId);
    }
    setExpandedBatches(newExpanded);
  };

  // Toggle contact expansion
  const toggleContact = async (contactId: number) => {
    const newExpanded = new Set(expandedContacts);
    if (newExpanded.has(contactId)) {
      newExpanded.delete(contactId);
    } else {
      newExpanded.add(contactId);
      // Load logs when expanding
      await loadContactLogs(contactId);
    }
    setExpandedContacts(newExpanded);
  };

  // Polling: Check if any batch is running or completing
  const hasRunningBatches = batches.some(b => b.status === 'running');
  const hasCompletingBatches = batches.some(b => 
    b.status === 'completed' || b.status === 'partially_completed'
  );

  // Poll batches when any are running or completing (to update campaign status)
  useCampaignBatchesPolling({
    campaignId: id ? parseInt(id) : null,
    enabled: (hasRunningBatches || hasCompletingBatches) && activeTab === 'batches',
    interval: 5000,
    onUpdate: async (data) => {
      if (data.batches) {
        setBatches(data.batches);
        // Also reload campaign data to get updated status
        if (id) {
          try {
            const campaignData = await api.getCampaign(id);
            setCampaign(campaignData.campaign);
          } catch (err) {
            console.error('Failed to reload campaign:', err);
          }
        }
      }
    },
  });

  // Poll contacts for expanded running batches
  useEffect(() => {
    if (!hasRunningBatches || expandedBatches.size === 0) return;

    const pollContacts = async () => {
      for (const batchId of expandedBatches) {
        const batch = batches.find(b => b.id === batchId);
        if (batch && batch.status === 'running') {
          try {
            const data = await api.getBatchContacts(batchId);
            setBatchContacts(prev => ({ ...prev, [batchId]: data.contacts || [] }));
          } catch (err) {
            console.error('Failed to poll batch contacts:', err);
          }
        }
      }
    };

    pollContacts(); // Initial poll
    const interval = setInterval(pollContacts, 5000);
    return () => clearInterval(interval);
  }, [expandedBatches, hasRunningBatches, batches]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'running':
        return 'bg-blue-100 text-blue-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getCallStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
      case 'connected':
      case 'finished':
        return 'bg-green-100 text-green-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'in_progress':
        return 'bg-blue-100 text-blue-800';
      case 'queued_in_dasha':
        return 'bg-purple-100 text-purple-800';
      case 'added_in_queue':
        return 'bg-yellow-100 text-yellow-800';
      case 'voicemail':
        return 'bg-orange-100 text-orange-800';
      case 'unavailable':
        return 'bg-gray-100 text-gray-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getBatchStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'running':
        return 'bg-blue-100 text-blue-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'partially_completed':
        return 'bg-yellow-100 text-yellow-800';
      case 'not_started':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (dateString: string) => {
    return formatDateSync(dateString);
  };

  const formatDuration = (seconds: number) => {
    if (seconds === 0) return '-';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  // Filter contacts based on current filters
  const filteredContacts = contacts.filter((contact) => {
    if (filters.phone && !contact.phone.toLowerCase().includes(filters.phone.toLowerCase())) {
      return false;
    }
    if (filters.contactStatus && contact.call_status !== filters.contactStatus) {
      return false;
    }
    if (filters.startDate && contact.last_attempt_at) {
      const attemptDate = new Date(contact.last_attempt_at);
      const startDate = new Date(filters.startDate);
      if (attemptDate < startDate) return false;
    }
    if (filters.endDate && contact.last_attempt_at) {
      const attemptDate = new Date(contact.last_attempt_at);
      const endDate = new Date(filters.endDate);
      if (attemptDate > endDate) return false;
    }
    return true;
  });

  // Filter call logs based on current filters
  const filteredCallLogs = callLogs.filter((log) => {
    if (filters.phone && log.contact?.phone && !log.contact.phone.toLowerCase().includes(filters.phone.toLowerCase())) {
      return false;
    }
    if (filters.callStatus && log.status !== filters.callStatus) {
      return false;
    }
    // Contact status filter
    if (filters.contactStatus && log.contact?.call_status !== filters.contactStatus) {
      return false;
    }
    // Duration filters
    if (filters.minDuration) {
      const minDuration = parseInt(filters.minDuration);
      if (!isNaN(minDuration) && log.duration_seconds < minDuration) {
        return false;
      }
    }
    if (filters.maxDuration) {
      const maxDuration = parseInt(filters.maxDuration);
      if (!isNaN(maxDuration) && log.duration_seconds > maxDuration) {
        return false;
      }
    }
    if (filters.startDate) {
      const logDate = log.started_at ? new Date(log.started_at) : new Date(log.timestamp);
      const startDate = new Date(filters.startDate);
      if (logDate < startDate) return false;
    }
    if (filters.endDate) {
      const logDate = log.finished_at ? new Date(log.finished_at) : (log.started_at ? new Date(log.started_at) : new Date(log.timestamp));
      const endDate = new Date(filters.endDate);
      if (logDate > endDate) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 py-3 px-4">
        <div className="bg-white shadow-lg rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <div className="mb-3">
              <div className="animate-pulse bg-gray-200 rounded h-5 w-32 mb-2"></div>
            </div>
          </div>
          <div className="px-4 py-3">
            <CampaignDetailsSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (!campaign) {
    // If no campaign and not loading, navigate back (error already shown as toast)
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-3 px-4">
      <div className="bg-white shadow-lg rounded-lg overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-4 py-3">
            <button
              onClick={() => navigate('/campaigns')}
              className="text-gray-600 hover:text-gray-900 mb-3 flex items-center transition-colors duration-200 text-xs"
            >
              <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Campaigns
            </button>
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h1 className="text-xl font-bold text-gray-900 mb-2">{campaign.name}</h1>
                <div className="flex items-center space-x-4 text-xs text-gray-600 mb-2">
                  <span className="flex items-center">
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                    </svg>
                    Agent: {agentMap[campaign.dasha_agent_id] ? (
                      <span>{agentMap[campaign.dasha_agent_id]} <span className="font-mono text-gray-500">({campaign.dasha_agent_id})</span></span>
                    ) : (
                      <span className="font-mono">{campaign.dasha_agent_id}</span>
                    )}
                  </span>
                  <span className="flex items-center">
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    Created: {formatDate(campaign.created_at)}
                  </span>
                </div>
                <div className="flex items-center space-x-2 mt-1">
                  <button
                    onClick={() => handleExportCampaignAnalytics('csv')}
                    disabled={campaign.status !== 'completed'}
                    title={campaign.status !== 'completed' ? 'Download available after campaign is completed' : 'Export campaign analytics as CSV'}
                    className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
                  >
                    <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Export CSV
                  </button>
                  <button
                    onClick={() => handleExportCampaignAnalytics('json')}
                    disabled={campaign.status !== 'completed'}
                    title={campaign.status !== 'completed' ? 'Download available after campaign is completed' : 'Export campaign analytics as JSON'}
                    className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
                  >
                    <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Export JSON
                  </button>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <span className={`px-2 py-1 inline-flex text-xs leading-4 font-semibold rounded-full ${getStatusColor(campaign.status)}`}>
                  {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                </span>
                {batches.length > 0 && batches.some(b => b.status === 'not_started') && (
                  <button
                    onClick={handleStartAllBatches}
                    disabled={startingAllBatches}
                    className="px-2 py-0.5.5 text-xs font-medium text-white bg-blue-600 border border-transparent rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-400 disabled:cursor-not-allowed transition-colors duration-200"
                  >
                    {startingAllBatches ? 'Starting...' : 'Start All Batches'}
                  </button>
                )}
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="px-2 py-0.5.5 text-xs font-medium text-white bg-red-600 border border-transparent rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-colors duration-200"
                >
                  <svg className="w-3 h-3 inline mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Delete
                </button>
              </div>
            </div>
          </div>

          <div className="px-4 py-3">

          {/* Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <div className="text-xs font-medium text-gray-600 mb-1">Total Contacts</div>
              <div className="text-2xl font-bold text-gray-900">{campaign.total_contacts}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <div className="text-xs font-medium text-gray-600 mb-1">Completed Calls</div>
              <div className="text-2xl font-bold text-gray-900">{campaign.completed_calls}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <div className="text-xs font-medium text-gray-600 mb-1">Success Rate</div>
              <div className="text-2xl font-bold text-gray-900">
                {campaign.total_contacts > 0
                  ? Math.round((campaign.completed_calls / campaign.total_contacts) * 100)
                  : 0}%
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200 mb-4">
            <nav className="-mb-px flex space-x-6">
              <button
                onClick={() => setActiveTab('batches')}
                className={`${
                  activeTab === 'batches'
                    ? 'border-gray-900 text-gray-900 font-semibold'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-xs transition-colors duration-200`}
              >
                Batches ({batches.length})
              </button>
              <button
                onClick={() => setActiveTab('contacts')}
                className={`${
                  activeTab === 'contacts'
                    ? 'border-gray-900 text-gray-900 font-semibold'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-xs transition-colors duration-200`}
              >
                Contacts ({filteredContacts.length})
              </button>
              <button
                onClick={() => setActiveTab('logs')}
                className={`${
                  activeTab === 'logs'
                    ? 'border-gray-900 text-gray-900 font-semibold'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-xs transition-colors duration-200`}
              >
                Call Logs ({filteredCallLogs.length})
              </button>
            </nav>
          </div>

          {/* Global Filter Section */}
          {(activeTab === 'contacts' || activeTab === 'logs') && (
            <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-gray-700">Filters</h3>
                <button
                  onClick={() => setFilters({ phone: '', callStatus: '', contactStatus: '', startDate: '', endDate: '', minDuration: '', maxDuration: '' })}
                  className="text-xs text-gray-600 hover:text-gray-900 underline"
                >
                  Clear All
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                {/* Phone Number Filter */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={filters.phone}
                    onChange={(e) => setFilters({ ...filters, phone: e.target.value })}
                    placeholder="Search phone..."
                    className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Status Filter for Call Logs */}
                {activeTab === 'logs' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Call Status</label>
                    <select
                      value={filters.callStatus}
                      onChange={(e) => setFilters({ ...filters, callStatus: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">All Statuses</option>
                      <option value="initiated">Initiated</option>
                      <option value="connected">Connected</option>
                      <option value="failed">Failed</option>
                    </select>
                  </div>
                )}

                {/* Contact Status Filter for Call Logs */}
                {activeTab === 'logs' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Contact Status</label>
                    <select
                      value={filters.contactStatus}
                      onChange={(e) => setFilters({ ...filters, contactStatus: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">All Statuses</option>
                      <option value="finished">Finished</option>
                      <option value="failed">Failed</option>
                      <option value="voicemail">Voicemail</option>
                      <option value="unavailable">Unavailable</option>
                      <option value="in_progress">In Progress</option>
                      <option value="queued_in_dasha">Queued in Dasha</option>
                      <option value="added_in_queue">Added in Queue</option>
                    </select>
                  </div>
                )}

                {/* Status Filter for Contacts */}
                {activeTab === 'contacts' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Contact Status</label>
                    <select
                      value={filters.contactStatus}
                      onChange={(e) => setFilters({ ...filters, contactStatus: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">All Statuses</option>
                      <option value="added_in_queue">Added in Queue</option>
                      <option value="queued_in_dasha">Queued in Dasha</option>
                      <option value="in_progress">In Progress</option>
                      <option value="finished">Finished</option>
                      <option value="failed">Failed</option>
                      <option value="voicemail">Voicemail</option>
                      <option value="unavailable">Unavailable</option>
                    </select>
                  </div>
                )}

                {/* Start Date Filter */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Start Date</label>
                  <input
                    type="datetime-local"
                    value={filters.startDate}
                    onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* End Date Filter */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">End Date</label>
                  <input
                    type="datetime-local"
                    value={filters.endDate}
                    onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Min Duration Filter - Only for Call Logs */}
                {activeTab === 'logs' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Min Duration (sec)</label>
                    <input
                      type="number"
                      value={filters.minDuration}
                      onChange={(e) => setFilters({ ...filters, minDuration: e.target.value })}
                      placeholder="e.g., 30"
                      min="0"
                      className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                )}

                {/* Max Duration Filter - Only for Call Logs */}
                {activeTab === 'logs' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Max Duration (sec)</label>
                    <input
                      type="number"
                      value={filters.maxDuration}
                      onChange={(e) => setFilters({ ...filters, maxDuration: e.target.value })}
                      placeholder="e.g., 300"
                      min="0"
                      className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Contacts Tab */}
          {activeTab === 'contacts' && (
            <div>
              {filteredContacts.length === 0 ? (
                <div className="text-center py-12">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <p className="mt-4 text-gray-500 text-xs font-medium">No contacts found</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Name
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Phone
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Retries
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Last Attempt
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredContacts.map((contact) => (
                        <tr key={contact.id} className="hover:bg-gray-50 transition-colors duration-150">
                          <td className="px-3 py-2 whitespace-nowrap text-xs font-medium text-gray-900">
                            {contact.name || <span className="text-gray-400 italic">No name</span>}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600 font-mono">
                            {contact.phone}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`px-2 py-0.5 inline-flex text-xs leading-4 font-semibold rounded-full ${getCallStatusColor(contact.call_status)}`}>
                              {contact.call_status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                              {contact.retry_count}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            {contact.last_attempt_at ? formatDate(contact.last_attempt_at) : <span className="text-gray-400">-</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Batches Tab */}
          {activeTab === 'batches' && (
            <div>
              {batches.length === 0 ? (
                <div className="text-center py-12">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <p className="mt-4 text-gray-500 text-xs font-medium">No batches found</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {batches.map((batch) => {
                    const progress = batch.total_leads > 0 
                      ? Math.round((batch.processed_leads / batch.total_leads) * 100) 
                      : 0;
                    const isExpanded = expandedBatches.has(batch.id);
                    const batchContactsList = batchContacts[batch.id] || [];
                    const isLoadingContacts = loadingContacts[batch.id];

                    return (
                      <div key={batch.id} className="border border-gray-200 rounded-lg overflow-hidden">
                        {/* Batch Header - Always Visible */}
                        <div 
                          className="bg-white hover:bg-gray-50 transition-colors duration-150 cursor-pointer"
                          onClick={() => toggleBatch(batch.id)}
                        >
                          <div className="px-3 py-2 flex items-center justify-between">
                            <div className="flex items-center space-x-4 flex-1">
                              <button className="text-gray-400 hover:text-gray-600 transition-colors">
                                {isExpanded ? (
                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                  </svg>
                                ) : (
                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                  </svg>
                                )}
                              </button>
                              <div className="flex-1">
                                <div className="flex items-center space-x-4">
                                  <span className="text-xs font-semibold text-gray-900">Batch {batch.batch_number}</span>
                                  <span className={`px-2 py-0.5 inline-flex text-xs leading-4 font-semibold rounded-full ${getBatchStatusColor(batch.status)}`}>
                                    {batch.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                  </span>
                                  <div className="flex items-center flex-1 max-w-md">
                                    <div className="w-full bg-gray-200 rounded-full h-2.5 mr-3">
                                      <div
                                        className={`h-2.5 rounded-full transition-all duration-300 ${
                                          batch.status === 'completed'
                                            ? 'bg-green-600'
                                            : batch.status === 'failed'
                                            ? 'bg-red-600'
                                            : 'bg-blue-600'
                                        }`}
                                        style={{ width: `${progress}%` }}
                                      ></div>
                                    </div>
                                    <span className="text-xs text-gray-600 min-w-[80px]">
                                      {batch.processed_leads}/{batch.total_leads} ({progress}%)
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-6 mt-2 text-xs text-gray-500">
                                  <span>Created: {formatDate(batch.created_at)}</span>
                                  {batch.started_at && <span>Started: {formatDate(batch.started_at)}</span>}
                                  {batch.completed_at && <span>Completed: {formatDate(batch.completed_at)}</span>}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center space-x-3">
                              {batch.status === 'not_started' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartBatch(batch.id);
                                  }}
                                  disabled={startingBatch === batch.id || startingAllBatches}
                                  className="inline-flex items-center px-2 py-0.5.5 text-xs font-medium text-white bg-blue-600 border border-transparent rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-400 disabled:cursor-not-allowed transition-colors duration-200"
                                >
                                  {startingBatch === batch.id ? 'Starting...' : 'Start Batch'}
                                </button>
                              )}
                              {(batch.status === 'completed' || batch.status === 'partially_completed') && (
                                <>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleExportBatchAnalytics(batch.id, 'csv');
                                    }}
                                    title="Export batch analytics as CSV"
                                    className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200"
                                  >
                                    <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                    CSV
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleExportBatchAnalytics(batch.id, 'json');
                                    }}
                                    title="Export batch analytics as JSON"
                                    className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200"
                                  >
                                    <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                    JSON
                                  </button>
                                </>
                              )}
                              {(batch.status !== 'completed' && batch.status !== 'partially_completed' && batch.status !== 'not_started') && (
                                <>
                                  <button
                                    disabled
                                    title="Download available after batch is completed"
                                    className="inline-flex items-center px-2 py-0.5.5 text-xs font-medium text-gray-400 bg-gray-100 border border-gray-300 rounded-lg opacity-50 cursor-not-allowed"
                                  >
                                    <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                    CSV
                                  </button>
                                  <button
                                    disabled
                                    title="Download available after batch is completed"
                                    className="inline-flex items-center px-2 py-0.5.5 text-xs font-medium text-gray-400 bg-gray-100 border border-gray-300 rounded-lg opacity-50 cursor-not-allowed"
                                  >
                                    <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                    JSON
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Expanded Content - Contacts */}
                        {isExpanded && (
                          <div className="border-t border-gray-200 bg-gray-50">
                            {isLoadingContacts ? (
                              <div className="px-3 py-2">
                                <div className="animate-pulse bg-gray-200 rounded h-4 w-32 mb-4"></div>
                                <BatchContactsSkeleton />
                              </div>
                            ) : batchContactsList.length === 0 ? (
                              <div className="px-6 py-8 text-center text-xs text-gray-500">
                                No contacts found in this batch
                              </div>
                            ) : (
                              <div className="px-3 py-2">
                                <h3 className="text-xs font-semibold text-gray-700 mb-4">Contacts ({batchContactsList.length})</h3>
                                <div className="space-y-2">
                                  {batchContactsList.map((contact) => {
                                    const isContactExpanded = expandedContacts.has(contact.id);
                                    const contactLogsList = contactLogs[contact.id] || [];

                                    return (
                                      <div key={contact.id} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                                        {/* Contact Header */}
                                        <div 
                                          className="px-4 py-3 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                                          onClick={() => toggleContact(contact.id)}
                                        >
                                          <div className="flex items-center space-x-3 flex-1">
                                            <button className="text-gray-400 hover:text-gray-600">
                                              {isContactExpanded ? (
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                              ) : (
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                                </svg>
                                              )}
                                            </button>
                                            <div className="flex-1">
                                              <div className="flex items-center space-x-3">
                                                <span className="text-xs font-medium text-gray-900">
                                                  {contact.name || <span className="text-gray-400 italic">No name</span>}
                                                </span>
                                                <span className="text-xs text-gray-600 font-mono">{contact.phone}</span>
                                                <span className={`px-2 py-0.5 inline-flex text-xs leading-4 font-semibold rounded-full ${getCallStatusColor(contact.call_status)}`}>
                                                  {contact.call_status.replace('_', ' ')}
                                                </span>
                                                {contact.retry_count > 0 && (
                                                  <span className="text-xs text-gray-500">Retries: {contact.retry_count}</span>
                                                )}
                                              </div>
                                              {contact.last_attempt_at && (
                                                <div className="text-xs text-gray-500 mt-1">
                                                  Last attempt: {formatDate(contact.last_attempt_at)}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        {/* Contact Call Logs */}
                                        {isContactExpanded && (
                                          <div className="border-t border-gray-200 bg-gray-50 px-4 py-3">
                                            {contactLogsList.length === 0 ? (
                                              <p className="text-xs text-gray-500">No call logs yet</p>
                                            ) : (
                                              <div className="space-y-2">
                                                <h4 className="text-xs font-semibold text-gray-700 mb-2">Call Logs ({contactLogsList.length})</h4>
                                                {contactLogsList.map((log) => (
                                                  <div key={log.id} className="bg-white border border-gray-200 rounded p-3 text-xs">
                                                    <div className="flex items-center justify-between mb-2">
                                                      <span className={`px-2 py-0.5 inline-flex text-xs font-semibold rounded-full ${getCallStatusColor(contact.call_status || log.status)}`}>
                                                        {(contact.call_status || log.status).replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                                      </span>
                                                      <span className="text-gray-500">{formatDate(log.timestamp)}</span>
                                                    </div>
                                                    <div className="space-y-1 text-gray-600">
                                                      {log.duration_seconds > 0 && (
                                                        <div>Duration: {formatDuration(log.duration_seconds)}</div>
                                                      )}
                                                      {log.error_message && (
                                                        <div className="text-gray-700">Reason: {log.error_message}</div>
                                                      )}
                                                      {log.transcript_available && log.transcript && (
                                                        <div className="mt-2">
                                                          <div className="font-semibold mb-1">Transcript:</div>
                                                          <div className="bg-gray-50 p-2 rounded text-xs whitespace-pre-wrap max-h-32 overflow-y-auto">
                                                            {log.transcript}
                                                          </div>
                                                        </div>
                                                      )}
                                                      <div className="flex items-center space-x-2 mt-2">
                                                        {log.inspector_url && (
                                                          <a
                                                            href={log.inspector_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center px-2 py-1 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                                                          >
                                                            Inspector
                                                          </a>
                                                        )}
                                                        {log.recording_url && (
                                                          <audio
                                                            controls
                                                            className="h-7 max-w-[200px] rounded"
                                                            src={log.recording_url}
                                                          >
                                                            Your browser does not support the audio element.
                                                          </audio>
                                                        )}
                                                      </div>
                                                    </div>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Call Logs Tab */}
          {activeTab === 'logs' && (
            <div>
              {filteredCallLogs.length === 0 ? (
                <div className="text-center py-12">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <p className="mt-4 text-gray-500 text-xs font-medium">No call logs found</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Started
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Finished
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Phone
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Batch
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Duration
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Reason
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredCallLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-gray-50 transition-colors duration-150">
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            {log.started_at ? formatDate(log.started_at) : <span className="text-gray-400">-</span>}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            {log.finished_at ? formatDate(log.finished_at) : <span className="text-gray-400">-</span>}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs font-mono text-gray-600">
                            {log.contact?.phone || <span className="text-gray-400">-</span>}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            {log.contact?.batch?.batch_number ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                                Batch {log.contact.batch.batch_number}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`px-2 py-0.5 inline-flex text-xs leading-4 font-semibold rounded-full ${getCallStatusColor(log.contact?.call_status || log.status)}`}>
                              {(log.contact?.call_status || log.status).replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-600">
                            {formatDuration(log.duration_seconds)}
                          </td>
                          <td className="px-3 py-2 text-xs text-gray-600 max-w-xs truncate" title={log.error_message || undefined}>
                            {log.error_message ? (
                              <span className="text-gray-800">{log.error_message}</span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs font-medium">
                            <div className="flex items-center space-x-2 flex-wrap gap-2">
                              {log.transcript_available && log.transcript && (
                                <button
                                  onClick={() => setTranscriptModal({ logId: log.id, transcript: log.transcript! })}
                                  className="inline-flex items-center px-2 py-0.5 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 transition-all duration-200"
                                  title="View transcript"
                                >
                                  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                  </svg>
                                  Transcript
                                </button>
                              )}
                              {log.inspector_url && (
                                <a
                                  href={log.inspector_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center px-2 py-0.5 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 transition-all duration-200 whitespace-nowrap"
                                >
                                  <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  Inspector
                                </a>
                              )}
                              {log.recording_url && (
                                <div className="flex items-center space-x-2">
                                  <a
                                    href={log.recording_url}
                                    download
                                    className="inline-flex items-center px-2 py-1 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                                    title="Download recording"
                                  >
                                    <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                  </a>
                                  <audio
                                    controls
                                    className="h-9 max-w-[220px] rounded-lg"
                                    src={log.recording_url}
                                  >
                                    Your browser does not support the audio element.
                                  </audio>
                                </div>
                              )}
                              {!log.inspector_url && !log.recording_url && !log.transcript_available && (
                                <span className="text-xs text-gray-400">-</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
        {/* Delete Campaign Modal */}
        <DeleteCampaignModal
          isOpen={showDeleteModal}
          campaignName={campaign?.name || ''}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleDeleteCampaign}
          isDeleting={isDeleting}
        />

        {/* Transcript Modal */}
        {transcriptModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setTranscriptModal(null)}>
            <div className="bg-white rounded-lg p-4 max-w-3xl w-full mx-4 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-3 border-b border-gray-200 pb-2">
                <h3 className="text-sm font-semibold text-gray-900">Call Transcript</h3>
                <button
                  onClick={() => setTranscriptModal(null)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                  title="Close"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="bg-gray-50 p-4 rounded text-sm whitespace-pre-wrap border border-gray-200 font-mono max-h-[60vh] overflow-y-auto">
                {transcriptModal.transcript}
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => setTranscriptModal(null)}
                  className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
}

