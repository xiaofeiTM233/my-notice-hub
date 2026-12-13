// lib/shared/contracts/access.ts
import { z } from 'zod'
import { API_KEY_CHANNEL_MODES, API_KEY_PERMISSIONS, CHANNEL_VISIBILITIES } from '@/lib/shared/constants'

const channelNameSchema = z.string().trim().min(1).max(60)

export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  permission: z.enum(API_KEY_PERMISSIONS).default('read'),
  channelMode: z.enum(API_KEY_CHANNEL_MODES).default('public'),
  channels: z.array(channelNameSchema).max(100).default([]),
  enabled: z.boolean().default(true),
  expiresAt: z.number().int().min(0).nullable().optional(),
})

export const apiKeyUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  permission: z.enum(API_KEY_PERMISSIONS).optional(),
  channelMode: z.enum(API_KEY_CHANNEL_MODES).optional(),
  channels: z.array(channelNameSchema).max(100).optional(),
  enabled: z.boolean().optional(),
  expiresAt: z.number().int().min(0).nullable().optional(),
})

export const channelPolicyPatchSchema = z.object({
  channel: channelNameSchema,
  // null 表示删除频道策略，回落到站点默认可见性。
  visibility: z.enum(CHANNEL_VISIBILITIES).nullable(),
})
