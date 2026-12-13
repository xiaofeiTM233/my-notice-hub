// app/api/admin/access/route.ts
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import { getChannelAccessState } from '@/lib/server/access'
import { ApiKey, type IApiKey } from '@/lib/server/models/api-key'
import { toApiKeyDto } from '@/lib/server/dto'
import { getChannelStats } from '@/lib/server/queries/notice'
import dbConnect from '@/lib/db'
import type { AccessOverviewDto } from '@/lib/shared/types'

export const GET = withApi(async () => {
  await requireAdmin()
  await dbConnect()

  const [state, channels, keys] = await Promise.all([
    getChannelAccessState(),
    getChannelStats(),
    ApiKey.find().sort({ _id: -1 }).lean<IApiKey[]>(),
  ])

  const overview: AccessOverviewDto = {
    defaultVisibility: state.defaultVisibility,
    channels: channels.map((item) => {
      const override = state.overrides.get(item.channel)
      return {
        channel: item.channel,
        count: item.count,
        visibility: override ?? state.defaultVisibility,
        inherited: override === undefined,
      }
    }),
    apiKeys: keys.map(toApiKeyDto),
  }
  return overview
})
