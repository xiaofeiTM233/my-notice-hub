// app/api/media/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { hiddenMediaIds, resolveAccess, resolveVisibleChannels } from '@/lib/server/access'
import { parseMediaQuery } from '@/lib/shared/contracts/media'
import { listMedia } from '@/lib/server/queries/media'

export const GET = withApi(async (request: NextRequest) => {
  const query = parseMediaQuery(request.nextUrl.searchParams)
  const access = await resolveAccess(request)
  const channels = await resolveVisibleChannels(access)
  const excluded = await hiddenMediaIds(channels)
  return listMedia(query, excluded)
}, { cacheControl: 'private, no-store' })
