// app/api/admin/access/channels/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import { readJson } from '@/lib/server/params'
import { clearChannelAccessCache } from '@/lib/server/access'
import { ChannelPolicy } from '@/lib/server/models/channel-policy'
import { channelPolicyPatchSchema } from '@/lib/shared/contracts/access'
import dbConnect from '@/lib/db'

export const PATCH = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const input = channelPolicyPatchSchema.parse(await readJson(request))

  await dbConnect()
  if (input.visibility === null) {
    await ChannelPolicy.deleteOne({ channel: input.channel })
  } else {
    await ChannelPolicy.updateOne(
      { channel: input.channel },
      { $set: { visibility: input.visibility } },
      { upsert: true },
    )
  }
  clearChannelAccessCache()
  return { channel: input.channel, visibility: input.visibility }
})
