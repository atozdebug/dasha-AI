/**
 * Call Log Repository
 * Handles database operations for campaigns, contacts, and call logs
 */

import { getDatabase } from './db';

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
  status: 'initiated' | 'connected' | 'failed';
  timestamp?: string;
  duration_seconds: number;
  error_message?: string | null;
}

/**
 * Create a new campaign
 */
export function createCampaign(campaign: CampaignRecord): number {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO campaigns (name, dasha_agent_id, status, total_contacts, completed_calls)
    VALUES (?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    campaign.name,
    campaign.dasha_agent_id,
    campaign.status,
    campaign.total_contacts,
    campaign.completed_calls
  );

  return result.lastInsertRowid as number;
}

/**
 * Update campaign
 */
export function updateCampaign(
  campaignId: number,
  updates: {
    status?: CampaignRecord['status'];
    total_contacts?: number;
    completed_calls?: number;
  }
): void {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];

  if (updates.status !== undefined) {
    fields.push('status = ?');
    values.push(updates.status);
  }
  if (updates.total_contacts !== undefined) {
    fields.push('total_contacts = ?');
    values.push(updates.total_contacts);
  }
  if (updates.completed_calls !== undefined) {
    fields.push('completed_calls = ?');
    values.push(updates.completed_calls);
  }

  if (fields.length > 0) {
    values.push(campaignId);
    const stmt = db.prepare(`
      UPDATE campaigns
      SET ${fields.join(', ')}
      WHERE id = ?
    `);
    stmt.run(...values);
  }
}

/**
 * Get campaign by ID
 */
export function getCampaign(campaignId: number): CampaignRecord | null {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaigns WHERE id = ?
  `);

  return stmt.get(campaignId) as CampaignRecord | null;
}

/**
 * Get campaign by name (for lookup)
 */
export function getCampaignByName(name: string): CampaignRecord | null {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaigns WHERE name = ? ORDER BY created_at DESC LIMIT 1
  `);

  return stmt.get(name) as CampaignRecord | null;
}

/**
 * Get all campaigns
 */
export function getAllCampaigns(limit: number = 50): CampaignRecord[] {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaigns
    ORDER BY created_at DESC
    LIMIT ?
  `);

  return stmt.all(limit) as CampaignRecord[];
}

/**
 * Create campaign contact
 */
export function createCampaignContact(contact: CampaignContactRecord): number {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO campaign_contacts (campaign_id, name, phone, metadata, call_status, retry_count, last_attempt_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    contact.campaign_id,
    contact.name || null,
    contact.phone,
    contact.metadata || null,
    contact.call_status,
    contact.retry_count,
    contact.last_attempt_at || null
  );

  return result.lastInsertRowid as number;
}

/**
 * Create multiple campaign contacts in batch
 */
export function createCampaignContactsBatch(contacts: CampaignContactRecord[]): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO campaign_contacts (campaign_id, name, phone, metadata, call_status, retry_count, last_attempt_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((contactList: CampaignContactRecord[]) => {
    for (const contact of contactList) {
      stmt.run(
        contact.campaign_id,
        contact.name || null,
        contact.phone,
        contact.metadata || null,
        contact.call_status,
        contact.retry_count,
        contact.last_attempt_at || null
      );
    }
  });

  insertMany(contacts);
}

/**
 * Update campaign contact
 */
export function updateCampaignContact(
  contactId: number,
  updates: {
    call_status?: CampaignContactRecord['call_status'];
    retry_count?: number;
    last_attempt_at?: string;
  }
): void {
  const db = getDatabase();
  const fields: string[] = [];
  const values: any[] = [];

  if (updates.call_status !== undefined) {
    fields.push('call_status = ?');
    values.push(updates.call_status);
  }
  if (updates.retry_count !== undefined) {
    fields.push('retry_count = ?');
    values.push(updates.retry_count);
  }
  if (updates.last_attempt_at !== undefined) {
    fields.push('last_attempt_at = ?');
    values.push(updates.last_attempt_at);
  }

  if (fields.length > 0) {
    values.push(contactId);
    const stmt = db.prepare(`
      UPDATE campaign_contacts
      SET ${fields.join(', ')}
      WHERE id = ?
    `);
    stmt.run(...values);
  }
}

/**
 * Get contacts for a campaign
 */
export function getCampaignContacts(campaignId: number): CampaignContactRecord[] {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaign_contacts
    WHERE campaign_id = ?
    ORDER BY id ASC
  `);

  return stmt.all(campaignId) as CampaignContactRecord[];
}

/**
 * Create call log entry
 */
export function createCallLog(callLog: CampaignCallLogRecord): number {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO campaign_call_logs (campaign_id, contact_id, status, duration_seconds, error_message)
    VALUES (?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    callLog.campaign_id,
    callLog.contact_id,
    callLog.status,
    callLog.duration_seconds,
    callLog.error_message || null
  );

  return result.lastInsertRowid as number;
}

/**
 * Create multiple call logs in batch
 */
export function createCallLogsBatch(callLogs: CampaignCallLogRecord[]): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO campaign_call_logs (campaign_id, contact_id, status, duration_seconds, error_message)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((logs: CampaignCallLogRecord[]) => {
    for (const log of logs) {
      stmt.run(
        log.campaign_id,
        log.contact_id,
        log.status,
        log.duration_seconds,
        log.error_message || null
      );
    }
  });

  insertMany(callLogs);
}

/**
 * Get call logs for a campaign
 */
export function getCallLogsForCampaign(campaignId: number, limit: number = 100): CampaignCallLogRecord[] {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaign_call_logs
    WHERE campaign_id = ?
    ORDER BY timestamp DESC
    LIMIT ?
  `);

  return stmt.all(campaignId, limit) as CampaignCallLogRecord[];
}

/**
 * Get call logs for a contact
 */
export function getCallLogsForContact(contactId: number): CampaignCallLogRecord[] {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM campaign_call_logs
    WHERE contact_id = ?
    ORDER BY timestamp DESC
  `);

  return stmt.all(contactId) as CampaignCallLogRecord[];
}

/**
 * Get call statistics
 */
export function getCallStatistics(): {
  totalCampaigns: number;
  totalContacts: number;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
} {
  const db = getDatabase();

  const campaignStats = db.prepare(`
    SELECT 
      COUNT(*) as total_campaigns,
      SUM(total_contacts) as total_contacts,
      SUM(completed_calls) as completed_calls
    FROM campaigns
  `).get() as any;

  const callLogStats = db.prepare(`
    SELECT 
      COUNT(*) as total_calls,
      SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END) as successful_calls,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_calls
    FROM campaign_call_logs
  `).get() as any;

  return {
    totalCampaigns: campaignStats.total_campaigns || 0,
    totalContacts: campaignStats.total_contacts || 0,
    totalCalls: callLogStats.total_calls || 0,
    successfulCalls: callLogStats.successful_calls || 0,
    failedCalls: callLogStats.failed_calls || 0,
  };
}

/**
 * Get campaign with contacts and logs
 */
export function getCampaignDetails(campaignId: number): {
  campaign: CampaignRecord | null;
  contacts: CampaignContactRecord[];
  callLogs: CampaignCallLogRecord[];
} {
  const campaign = getCampaign(campaignId);
  const contacts = campaign ? getCampaignContacts(campaignId) : [];
  const callLogs = campaign ? getCallLogsForCampaign(campaignId) : [];

  return {
    campaign,
    contacts,
    callLogs,
  };
}

/**
 * Delete a campaign (cascade deletes contacts and logs)
 */
export function deleteCampaign(campaignId: number): void {
  const db = getDatabase();
  const stmt = db.prepare('DELETE FROM campaigns WHERE id = ?');
  stmt.run(campaignId);
}
