// app/api/channels/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { resolveAccess, resolveVisibleChannels } from '@/lib/server/access'
import { getChannelStats } from '@/lib/server/queries/notice'

export const GET = withApi(async (request: NextRequest) => {
  const access = await resolveAccess(request)
  const channels = await resolveVisibleChannels(access)
  return getChannelStats(channels)
}, { cacheControl: 'private, no-store' })
