/**
 * Create Campaign Modal
 * Modal for creating a new campaign
 */

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import FileUpload from './FileUpload';
import CSVFormatGuide from './CSVFormatGuide';
import { api } from '../api';
import { useAgents } from '../context/AgentsContext';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void; // Callback after successful creation
}

export default function CreateCampaignModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateCampaignModalProps) {
  const [loading, setLoading] = useState(false);
  const { agents, isLoading: loadingAgents, error: agentsError } = useAgents();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    agentId: '',
    batchSize: '200', // keep as string to allow typing/clearing
  });
  const [csvFile, setCsvFile] = useState<File | null>(null);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      // Reset form when opening
      setFormData({ name: '', agentId: '', batchSize: '200' });
      setCsvFile(null);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  // Show agents error if available
  useEffect(() => {
    if (agentsError) {
      setError(agentsError);
    } else if (agents.length === 0 && !loadingAgents && isOpen) {
      setError('No agents found. Please check your Dasha API key and ensure you have agents created in your Dasha account.');
    }
  }, [agentsError, agents, loadingAgents, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    if (!formData.name || !formData.agentId) {
      const errorMessage = 'Please fill in all required fields';
      toast.error(errorMessage);
      setError(errorMessage);
      setLoading(false);
      return;
    }

    if (!csvFile) {
      const errorMessage = 'Please upload a CSV file';
      toast.error(errorMessage);
      setError(errorMessage);
      setLoading(false);
      return;
    }

    try {
      const formDataToSend = new FormData();
      formDataToSend.append('name', formData.name);
      formDataToSend.append('agentId', formData.agentId);
      const batchSizeNumber = parseInt(formData.batchSize, 10);
      const safeBatchSize = Number.isFinite(batchSizeNumber) && batchSizeNumber > 0 ? batchSizeNumber : 200;
      formDataToSend.append('batchSize', safeBatchSize.toString());
      formDataToSend.append('csv', csvFile);

      const data = await api.createCampaign(formDataToSend);

      if (data.success) {
        toast.success('Campaign created successfully!');
        setSuccess(`Campaign created successfully!`);
        // Call onSuccess callback to refresh campaigns list
        if (onSuccess) {
          setTimeout(() => {
            onSuccess();
            onClose(); // Close modal after refresh
          }, 1500);
        } else {
          setTimeout(() => {
            onClose();
          }, 2000);
        }
      } else {
        const errorMessage = data.message || 'Failed to create campaign';
        toast.error(errorMessage);
        setError(errorMessage);
      }
    } catch (err: any) {
      const errorMessage = 'Failed to create campaign: ' + err.message;
      toast.error(errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
        onClick={onClose}
      ></div>

      {/* Modal */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Create New Campaign</h3>
            <button
              onClick={onClose}
              disabled={loading}
              className="text-gray-400 hover:text-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Two Column Layout: Campaign Name + Agent */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Campaign Name */}
                <div>
                  <label htmlFor="modal-name" className="block text-sm font-medium text-gray-700 mb-1">
                    Campaign Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="modal-name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="My Campaign"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
                  />
                </div>

                {/* Agent Selection */}
                <div>
                  <label htmlFor="modal-agentId" className="block text-sm font-medium text-gray-700 mb-1">
                    Dasha Agent <span className="text-red-500">*</span>
                  </label>
                  {loadingAgents ? (
                    <div className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-gray-50">
                      <p className="text-xs text-gray-500">Loading agents...</p>
                    </div>
                  ) : (
                    <select
                      id="modal-agentId"
                      required
                      value={formData.agentId}
                      onChange={(e) => setFormData({ ...formData, agentId: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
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
              </div>

              {/* Batch Size */}
              <div>
                <label htmlFor="modal-batchSize" className="block text-sm font-medium text-gray-700 mb-1">
                  Batch Size <span className="text-gray-500">(optional)</span>
                </label>
                <input
                  type="number"
                  id="modal-batchSize"
                  min="1"
                  max="1000"
                  value={formData.batchSize}
                  onChange={(e) => setFormData({ ...formData, batchSize: e.target.value })}
                  placeholder="200"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-gray-500 focus:border-gray-500"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Number of contacts per batch (default: 200)
                </p>
              </div>

              {/* CSV Upload */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contacts (CSV File) <span className="text-red-500">*</span>
                </label>
                <FileUpload
                  onFileSelect={(file) => setCsvFile(file)}
                  selectedFile={csvFile}
                  loading={loading}
                />
                <div className="mt-2">
                  <CSVFormatGuide />
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {/* Success Message */}
              {success && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                  <p className="text-sm text-green-700">{success}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || loadingAgents || !formData.name || !formData.agentId || !csvFile}
                  className="px-4 py-2 text-sm font-medium text-white bg-gray-900 border border-transparent rounded-lg hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? (
                    <span className="flex items-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Creating...
                    </span>
                  ) : (
                    'Create Campaign'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

