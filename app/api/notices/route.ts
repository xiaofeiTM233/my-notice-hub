// app/api/notices/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { resolveAccess, resolveVisibleChannels } from '@/lib/server/access'
import { noticeQuerySchema } from '@/lib/shared/contracts/notice'
import { parseNoticeQuery } from '@/lib/shared/notice-query'
import { listNotices } from '@/lib/server/queries/notice'

export const GET = withApi(async (request: NextRequest) => {
  const query = noticeQuerySchema.parse(parseNoticeQuery(request.nextUrl.searchParams))
  const access = await resolveAccess(request)
  const channels = await resolveVisibleChannels(access)
  return listNotices(query, 'public', channels)
}, { cacheControl: 'private, no-store' })
