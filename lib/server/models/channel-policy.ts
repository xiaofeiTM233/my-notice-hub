// lib/server/models/channel-policy.ts
import { Schema, model, models, type Model, type Types } from 'mongoose'
import { CHANNEL_VISIBILITIES, type ChannelVisibility } from '@/lib/shared/constants'

export interface IChannelPolicy {
  _id: Types.ObjectId
  channel: string
  visibility: ChannelVisibility
}

const channelPolicySchema = new Schema<IChannelPolicy>(
  {
    channel: { type: String, required: true },
    visibility: { type: String, enum: CHANNEL_VISIBILITIES, required: true },
  },
  { versionKey: false },
)

channelPolicySchema.index({ channel: 1 }, { unique: true })

export const ChannelPolicy: Model<IChannelPolicy> =
  (models.ChannelPolicy as Model<IChannelPolicy> | undefined) ??
  model<IChannelPolicy>('ChannelPolicy', channelPolicySchema)
