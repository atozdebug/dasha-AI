import { z } from 'zod';
import { CampaignStatus } from '../types/enums';

export const createCampaignSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Campaign name is required'),
    dasha_agent_id: z.string().min(1, 'Dasha Agent ID is required'),
    total_contacts: z.number().int().min(0).optional(),
  }),
});

export const updateCampaignSchema = z.object({
  params: z.object({
    campaignId: z.string().regex(/^\d+$/, 'Campaign ID must be a number'),
  }),
  body: z.object({
    status: z.nativeEnum(CampaignStatus).optional(),
    total_contacts: z.number().int().min(0).optional(),
    completed_calls: z.number().int().min(0).optional(),
  }),
});

export const campaignIdSchema = z.object({
  params: z.object({
    campaignId: z.string().regex(/^\d+$/, 'Campaign ID must be a number'),
  }),
});

export const campaignLogsSchema = z.object({
  params: z.object({
    campaignId: z.string().regex(/^\d+$/, 'Campaign ID must be a number'),
  }),
  query: z.object({
    limit: z.string().regex(/^\d+$/, 'Limit must be a number').optional(),
  }),
});

export const startCallSchema = z.object({
  body: z.object({
    endpoint: z.string().min(1, 'Endpoint (phone number) is required'),
    name: z.string().optional(),
  }),
});

export const batchIdSchema = z.object({
  params: z.object({
    batchId: z.string().regex(/^\d+$/, 'Batch ID must be a number'),
  }),
});

export const contactIdSchema = z.object({
  params: z.object({
    contactId: z.string().regex(/^\d+$/, 'Contact ID must be a number'),
  }),
});

