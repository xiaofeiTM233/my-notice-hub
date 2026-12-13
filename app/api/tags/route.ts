// app/api/tags/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { resolveAccess, resolveVisibleChannels } from '@/lib/server/access'
import { getTagStats } from '@/lib/server/queries/notice'

export const GET = withApi(async (request: NextRequest) => {
  const limitValue = Number(request.nextUrl.searchParams.get('limit') ?? 60)
  const limit = Number.isInteger(limitValue) && limitValue > 0 ? Math.min(limitValue, 100) : 60
  const access = await resolveAccess(request)
  const channels = await resolveVisibleChannels(access)
  return getTagStats(limit, channels)
}, { cacheControl: 'private, no-store' })
