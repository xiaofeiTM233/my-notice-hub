// lib/server/models/api-key.ts
import { Schema, model, models, type Model, type Types } from 'mongoose'
import {
  API_KEY_CHANNEL_MODES,
  API_KEY_PERMISSIONS,
  type ApiKeyChannelMode,
  type ApiKeyPermission,
} from '@/lib/shared/constants'

export interface IApiKey {
  _id: Types.ObjectId
  name: string
  prefix: string
  hash: string
  permission: ApiKeyPermission
  channelMode: ApiKeyChannelMode
  channels: string[]
  enabled: boolean
  expiresAt?: number
  lastUsedAt?: number
  createdAt: number
  updatedAt: number
}

const apiKeySchema = new Schema<IApiKey>(
  {
    name: { type: String, required: true },
    prefix: { type: String, required: true },
    hash: { type: String, required: true },
    permission: { type: String, enum: API_KEY_PERMISSIONS, required: true, default: 'read' },
    channelMode: { type: String, enum: API_KEY_CHANNEL_MODES, required: true, default: 'public' },
    channels: { type: [String], default: [] },
    enabled: { type: Boolean, required: true, default: true },
    expiresAt: { type: Number },
    lastUsedAt: { type: Number },
    createdAt: { type: Number, required: true, default: () => Math.floor(Date.now() / 1000) },
    updatedAt: { type: Number, required: true, default: () => Math.floor(Date.now() / 1000) },
  },
  { versionKey: false },
)

// 明文密钥不落库，只按 SHA-256 摘要查找。
apiKeySchema.index({ hash: 1 }, { unique: true })

export const ApiKey: Model<IApiKey> =
  (models.ApiKey as Model<IApiKey> | undefined) ?? model<IApiKey>('ApiKey', apiKeySchema)
