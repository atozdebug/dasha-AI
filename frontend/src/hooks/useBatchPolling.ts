/**
 * Custom hook for polling batch data
 * Polls batch information when enabled and batch is running
 */

import { useEffect, useRef } from 'react';
import { api } from '../api';

interface UseBatchPollingOptions {
  batchId: number | null;
  enabled: boolean;
  interval?: number; // Polling interval in milliseconds (default: 5000)
  onUpdate?: (data: any) => void;
}

/**
 * Poll a single batch for updates
 */
export function useBatchPolling({
  batchId,
  enabled,
  interval = 5000,
  onUpdate,
}: UseBatchPollingOptions) {
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!enabled || !batchId) return;

    const fetchData = async () => {
      try {
        const data = await api.getBatch(batchId);
        if (onUpdateRef.current) {
          onUpdateRef.current(data);
        }
      } catch (error) {
        console.error('Error polling batch:', error);
      }
    };

    fetchData(); // Initial load
    const pollInterval = setInterval(fetchData, interval);

    return () => clearInterval(pollInterval);
  }, [batchId, enabled, interval]);
}

/**
 * Poll batch contacts for updates
 */
export function useBatchContactsPolling({
  batchId,
  enabled,
  interval = 5000,
  onUpdate,
}: UseBatchPollingOptions) {
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!enabled || !batchId) return;

    const fetchData = async () => {
      try {
        const data = await api.getBatchContacts(batchId);
        if (onUpdateRef.current) {
          onUpdateRef.current(data);
        }
      } catch (error) {
        console.error('Error polling batch contacts:', error);
      }
    };

    fetchData(); // Initial load
    const pollInterval = setInterval(fetchData, interval);

    return () => clearInterval(pollInterval);
  }, [batchId, enabled, interval]);
}

/**
 * Poll all batches for a campaign
 */
export function useCampaignBatchesPolling({
  campaignId,
  enabled,
  interval = 5000,
  onUpdate,
}: {
  campaignId: number | null;
  enabled: boolean;
  interval?: number;
  onUpdate?: (data: any) => void;
}) {
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!enabled || !campaignId) return;

    const fetchData = async () => {
      try {
        const data = await api.getBatches(campaignId);
        if (onUpdateRef.current) {
          onUpdateRef.current(data);
        }
      } catch (error) {
        console.error('Error polling campaign batches:', error);
      }
    };

    fetchData(); // Initial load
    const pollInterval = setInterval(fetchData, interval);

    return () => clearInterval(pollInterval);
  }, [campaignId, enabled, interval]);
}

