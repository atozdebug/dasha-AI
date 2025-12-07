export enum CampaignStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum CampaignContactCallStatus {
  ADDED_IN_QUEUE = 'added_in_queue',  // Lead saved, waiting for user to start campaign
  QUEUED_IN_DASHA = 'queued_in_dasha', // Sent to Dasha, queued in Dasha's system
  IN_PROGRESS = 'in_progress',        // Call is currently being dialed or connected
  FINISHED = 'finished',              // Call successfully completed (human conversation)
  VOICEMAIL = 'voicemail',            // Voicemail detected during call
  FAILED = 'failed',                  // Telephony or system error — call never initiated
  UNAVAILABLE = 'unavailable',        // Rejected, invalid number, unreachable, busy, etc.
}

export enum CallLogStatus {
  INITIATED = 'initiated',
  CONNECTED = 'connected',
  FAILED = 'failed',
}

