/**
 * Create Campaign Page
 * Create a new campaign with name, contacts, and agent selection
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import FileUpload from '../components/FileUpload';
import CSVFormatGuide from '../components/CSVFormatGuide';
import { api } from '../api';
import { useAgents } from '../context/AgentsContext';

interface Agent {
  id: string;
  name: string;
  description?: string;
}

export default function CreateCampaignPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const { agents, isLoading: loadingAgents, error: agentsError } = useAgents(); // Use agents from context
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    agentId: '',
    batchSize: 200,
  });
  const [csvFile, setCsvFile] = useState<File | null>(null);

  // Show agents error if available
  useEffect(() => {
    if (agentsError) {
      setError(agentsError);
    } else if (agents.length === 0 && !loadingAgents) {
      setError('No agents found. Please check your Dasha API key and ensure you have agents created in your Dasha account.');
    }
  }, [agentsError, agents, loadingAgents]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    if (!formData.name || !formData.agentId) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    if (!csvFile) {
      setError('Please upload a CSV file');
      setLoading(false);
      return;
    }

    try {
      const formDataToSend = new FormData();
      formDataToSend.append('name', formData.name);
      formDataToSend.append('agentId', formData.agentId);
      formDataToSend.append('batchSize', formData.batchSize.toString());
      formDataToSend.append('csv', csvFile);

      const data = await api.createCampaign(formDataToSend);

      if (data.success) {
        setSuccess(`Campaign created successfully! ID: ${data.campaignId}`);
        setTimeout(() => {
          navigate('/campaigns');
        }, 2000);
      } else {
        setError(data.message || 'Failed to create campaign');
      }
    } catch (err: any) {
      setError('Failed to create campaign: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-12">
      <div className="max-w-[95%] mx-auto">
        <div className="bg-white shadow-lg rounded-lg overflow-hidden">
          <div className="px-10 py-8 border-b border-gray-200">
            <h1 className="text-3xl font-bold text-gray-900 mb-3">
              Create New Campaign
            </h1>
            <p className="text-gray-600">
              Create a campaign with contacts and select a Dasha agent
            </p>
          </div>

          <div className="px-10 py-8">
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Campaign Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Campaign Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="My Campaign"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
              />
            </div>

            {/* Agent Selection */}
            <div>
              <label htmlFor="agentId" className="block text-sm font-medium text-gray-700 mb-1">
                Dasha Agent <span className="text-red-500">*</span>
              </label>
              {loadingAgents ? (
                <div className="px-4 py-2.5 border border-gray-300 rounded-lg bg-gray-50">
                  <p className="text-sm text-gray-500">Loading agents...</p>
                </div>
              ) : (
                <select
                  id="agentId"
                  required
                  value={formData.agentId}
                  onChange={(e) => setFormData({ ...formData, agentId: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
                >
                  <option value="">Select an agent</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              )}
              {agents.length === 0 && !loadingAgents && (
                <p className="mt-1 text-xs text-red-600">
                  No agents found. Please check your Dasha API key.
                </p>
              )}
            </div>

            {/* Batch Size */}
            <div>
              <label htmlFor="batchSize" className="block text-sm font-medium text-gray-700 mb-1">
                Batch Size <span className="text-gray-500">(optional)</span>
              </label>
              <input
                type="number"
                id="batchSize"
                min="1"
                max="1000"
                value={formData.batchSize}
                onChange={(e) => setFormData({ ...formData, batchSize: parseInt(e.target.value) || 200 })}
                placeholder="200"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Number of contacts per batch (default: 200)
              </p>
            </div>

            {/* CSV Upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Contacts (CSV File) <span className="text-red-500">*</span>
              </label>
              <FileUpload
                onFileSelect={(file) => setCsvFile(file)}
                selectedFile={csvFile}
                loading={loading}
              />
              <CSVFormatGuide />
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            {/* Success Message */}
            {success && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-sm text-green-700">{success}</p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-6 border-t border-gray-200">
              <button
                type="button"
                onClick={() => navigate('/campaigns')}
                className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors duration-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || loadingAgents || !formData.name || !formData.agentId || !csvFile}
                className="px-5 py-2.5 text-sm font-medium text-white bg-gray-900 border border-transparent rounded-lg hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors duration-200"
              >
                {loading ? 'Creating...' : 'Create Campaign'}
              </button>
            </div>
          </form>
          </div>
        </div>
      </div>
    </div>
  );
}

