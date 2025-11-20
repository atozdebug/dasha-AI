/**
 * Call Log Repository
 * Handles database operations for campaigns, contacts, and call logs
 */

import { getDatabase, getClient } from './db';

export interface CampaignRecord {
  id?: number;
  name: string;
  dasha_agent_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_contacts: number;
  completed_calls: number;
  created_at?: string;
}

export interface CampaignContactRecord {
  id?: number;
  campaign_id: number;
  name?: string | null;
  phone: string;
  metadata?: string | null; // JSON stored as string
  call_status: 'pending' | 'in_progress' | 'completed' | 'failed';
  retry_count: number;
  last_attempt_at?: string | null;
}

export interface CampaignCallLogRecord {
  id?: number;
  campaign_id: number;
  contact_id: number;
  call_id?: string | null;
  status: 'initiated' | 'connected' | 'failed';
  timestamp?: string;
  duration_seconds: number;
  error_message?: string | null;
  inspector_url?: string | null;
  recording_url?: string | null;
}

/**
 * Create a new campaign
 */
export async function createCampaign(campaign: CampaignRecord): Promise<number> {
  const db = getDatabase();
  const result = await db.query(
    `INSERT INTO campaigns (name, dasha_agent_id, status, total_contacts, completed_calls)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      campaign.name,
      campaign.dasha_agent_id,
      campaign.status,
      campaign.total_contacts,
      campaign.completed_calls,
    ]
  );

  return result.rows[0].id;
}

/**
 * Update campaign
 */
export async function updateCampaign(
  campaignId: number,
  updates: {
    status?: CampaignRecord['status'];
    total_contacts?: number;
    completed_calls?: number;
  }
): Promise<void> {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  if (updates.status !== undefined) {
    fields.push(`status = $${paramIndex++}`);
    values.push(updates.status);
  }
  if (updates.total_contacts !== undefined) {
    fields.push(`total_contacts = $${paramIndex++}`);
    values.push(updates.total_contacts);
  }
  if (updates.completed_calls !== undefined) {
    fields.push(`completed_calls = $${paramIndex++}`);
    values.push(updates.completed_calls);
  }

  if (fields.length > 0) {
    values.push(campaignId);
    await db.query(
      `UPDATE campaigns
       SET ${fields.join(', ')}
       WHERE id = $${paramIndex}`,
      values
    );
  }
}

/**
 * Get campaign by ID
 */
export async function getCampaign(campaignId: number): Promise<CampaignRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaigns WHERE id = $1`,
    [campaignId]
  );

  return result.rows[0] as CampaignRecord | null || null;
}

/**
 * Get campaign by name (for lookup)
 */
export async function getCampaignByName(name: string): Promise<CampaignRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaigns WHERE name = $1 ORDER BY created_at DESC LIMIT 1`,
    [name]
  );

  return result.rows[0] as CampaignRecord | null || null;
}

/**
 * Get all campaigns
 */
export async function getAllCampaigns(limit: number = 50): Promise<CampaignRecord[]> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaigns
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );

  return result.rows as CampaignRecord[];
}

/**
 * Create campaign contact
 */
export async function createCampaignContact(contact: CampaignContactRecord): Promise<number> {
  const db = getDatabase();
  const result = await db.query(
    `INSERT INTO campaign_contacts (campaign_id, name, phone, metadata, call_status, retry_count, last_attempt_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      contact.campaign_id,
      contact.name || null,
      contact.phone,
      contact.metadata || null,
      contact.call_status,
      contact.retry_count,
      contact.last_attempt_at || null,
    ]
  );

  return result.rows[0].id;
}

/**
 * Create multiple campaign contacts in batch
 */
export async function createCampaignContactsBatch(contacts: CampaignContactRecord[]): Promise<void> {
  if (contacts.length === 0) return;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    for (const contact of contacts) {
      await client.query(
        `INSERT INTO campaign_contacts (campaign_id, name, phone, metadata, call_status, retry_count, last_attempt_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          contact.campaign_id,
          contact.name || null,
          contact.phone,
          contact.metadata || null,
          contact.call_status,
          contact.retry_count,
          contact.last_attempt_at || null,
        ]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Update campaign contact
 */
export async function updateCampaignContact(
  contactId: number,
  updates: {
    call_status?: CampaignContactRecord['call_status'];
    retry_count?: number;
    last_attempt_at?: string;
  }
): Promise<void> {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  if (updates.call_status !== undefined) {
    fields.push(`call_status = $${paramIndex++}`);
    values.push(updates.call_status);
  }
  if (updates.retry_count !== undefined) {
    fields.push(`retry_count = $${paramIndex++}`);
    values.push(updates.retry_count);
  }
  if (updates.last_attempt_at !== undefined) {
    fields.push(`last_attempt_at = $${paramIndex++}`);
    values.push(updates.last_attempt_at);
  }

  if (fields.length > 0) {
    values.push(contactId);
    await db.query(
      `UPDATE campaign_contacts
       SET ${fields.join(', ')}
       WHERE id = $${paramIndex}`,
      values
    );
  }
}

/**
 * Get contacts for a campaign
 */
export async function getCampaignContacts(campaignId: number): Promise<CampaignContactRecord[]> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaign_contacts
     WHERE campaign_id = $1
     ORDER BY id ASC`,
    [campaignId]
  );

  return result.rows as CampaignContactRecord[];
}

/**
 * Create call log entry
 */
export async function createCallLog(callLog: CampaignCallLogRecord): Promise<number> {
  const db = getDatabase();
  const result = await db.query(
    `INSERT INTO campaign_call_logs (campaign_id, contact_id, call_id, status, duration_seconds, error_message, inspector_url, recording_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      callLog.campaign_id,
      callLog.contact_id,
      callLog.call_id || null,
      callLog.status,
      callLog.duration_seconds,
      callLog.error_message || null,
      callLog.inspector_url || null,
      callLog.recording_url || null,
    ]
  );

  return result.rows[0].id;
}

/**
 * Create multiple call logs in batch
 */
export async function createCallLogsBatch(callLogs: CampaignCallLogRecord[]): Promise<void> {
  if (callLogs.length === 0) return;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    for (const log of callLogs) {
      await client.query(
        `INSERT INTO campaign_call_logs (campaign_id, contact_id, call_id, status, duration_seconds, error_message, inspector_url, recording_url, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          log.campaign_id,
          log.contact_id,
          log.call_id || null,
          log.status,
          log.duration_seconds,
          log.error_message || null,
          log.inspector_url || null,
          log.recording_url || null,
          log.timestamp || new Date().toISOString(),
        ]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get call logs for a campaign
 */
export async function getCallLogsForCampaign(campaignId: number, limit: number = 100): Promise<CampaignCallLogRecord[]> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaign_call_logs
     WHERE campaign_id = $1
     ORDER BY timestamp DESC
     LIMIT $2`,
    [campaignId, limit]
  );

  return result.rows as CampaignCallLogRecord[];
}

/**
 * Get call logs for a contact
 */
export async function getCallLogsForContact(contactId: number): Promise<CampaignCallLogRecord[]> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaign_call_logs
     WHERE contact_id = $1
     ORDER BY timestamp DESC`,
    [contactId]
  );

  return result.rows as CampaignCallLogRecord[];
}

/**
 * Get call statistics
 */
export async function getCallStatistics(): Promise<{
  totalCampaigns: number;
  totalContacts: number;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
}> {
  const db = getDatabase();

  const campaignStatsResult = await db.query(`
    SELECT 
      COUNT(*) as total_campaigns,
      SUM(total_contacts) as total_contacts,
      SUM(completed_calls) as completed_calls
    FROM campaigns
  `);

  const callLogStatsResult = await db.query(`
    SELECT 
      COUNT(*) as total_calls,
      SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END) as successful_calls,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_calls
    FROM campaign_call_logs
  `);

  const campaignStats = campaignStatsResult.rows[0];
  const callLogStats = callLogStatsResult.rows[0];

  return {
    totalCampaigns: parseInt(campaignStats.total_campaigns) || 0,
    totalContacts: parseInt(campaignStats.total_contacts) || 0,
    totalCalls: parseInt(callLogStats.total_calls) || 0,
    successfulCalls: parseInt(callLogStats.successful_calls) || 0,
    failedCalls: parseInt(callLogStats.failed_calls) || 0,
  };
}

/**
 * Get campaign with contacts and logs
 */
export async function getCampaignDetails(campaignId: number): Promise<{
  campaign: CampaignRecord | null;
  contacts: CampaignContactRecord[];
  callLogs: CampaignCallLogRecord[];
}> {
  const campaign = await getCampaign(campaignId);
  const contacts = campaign ? await getCampaignContacts(campaignId) : [];
  const callLogs = campaign ? await getCallLogsForCampaign(campaignId) : [];

  return {
    campaign,
    contacts,
    callLogs,
  };
}

/**
 * Get call log by call_id (from Dasha)
 */
export async function getCallLogByCallId(callId: string): Promise<CampaignCallLogRecord | null> {
  const db = getDatabase();
  const result = await db.query(
    `SELECT * FROM campaign_call_logs WHERE call_id = $1 ORDER BY timestamp DESC LIMIT 1`,
    [callId]
  );

  return result.rows[0] as CampaignCallLogRecord | null || null;
}

/**
 * Update call log status
 */
export async function updateCallLog(
  callLogId: number,
  updates: {
    status?: CampaignCallLogRecord['status'];
    duration_seconds?: number;
    error_message?: string | null;
    inspector_url?: string | null;
    recording_url?: string | null;
  }
): Promise<void> {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  if (updates.status !== undefined) {
    fields.push(`status = $${paramIndex++}`);
    values.push(updates.status);
  }
  if (updates.duration_seconds !== undefined) {
    fields.push(`duration_seconds = $${paramIndex++}`);
    values.push(updates.duration_seconds);
  }
  if (updates.error_message !== undefined) {
    fields.push(`error_message = $${paramIndex++}`);
    values.push(updates.error_message);
  }
  if (updates.inspector_url !== undefined) {
    fields.push(`inspector_url = $${paramIndex++}`);
    values.push(updates.inspector_url);
  }
  if (updates.recording_url !== undefined) {
    fields.push(`recording_url = $${paramIndex++}`);
    values.push(updates.recording_url);
  }

  if (fields.length > 0) {
    values.push(callLogId);
    await db.query(
      `UPDATE campaign_call_logs
       SET ${fields.join(', ')}
       WHERE id = $${paramIndex}`,
      values
    );
  }
}

/**
 * Update call log by call_id
 */
export async function updateCallLogByCallId(
  callId: string,
  updates: {
    status?: CampaignCallLogRecord['status'];
    duration_seconds?: number;
    error_message?: string | null;
    inspector_url?: string | null;
    recording_url?: string | null;
  }
): Promise<void> {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  if (updates.status !== undefined) {
    fields.push(`status = $${paramIndex++}`);
    values.push(updates.status);
  }
  if (updates.duration_seconds !== undefined) {
    fields.push(`duration_seconds = $${paramIndex++}`);
    values.push(updates.duration_seconds);
  }
  if (updates.error_message !== undefined) {
    fields.push(`error_message = $${paramIndex++}`);
    values.push(updates.error_message);
  }
  if (updates.inspector_url !== undefined) {
    fields.push(`inspector_url = $${paramIndex++}`);
    values.push(updates.inspector_url);
  }
  if (updates.recording_url !== undefined) {
    fields.push(`recording_url = $${paramIndex++}`);
    values.push(updates.recording_url);
  }

  if (fields.length > 0) {
    values.push(callId);
    await db.query(
      `UPDATE campaign_call_logs
       SET ${fields.join(', ')}
       WHERE call_id = $${paramIndex}`,
      values
    );
  }
}

/**
 * Delete a campaign (cascade deletes contacts and logs)
 */
export async function deleteCampaign(campaignId: number): Promise<void> {
  const db = getDatabase();
  await db.query('DELETE FROM campaigns WHERE id = $1', [campaignId]);
}
