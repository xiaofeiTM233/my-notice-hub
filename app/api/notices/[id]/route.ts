// app/api/notices/[id]/route.ts
import { withApi } from '@/lib/server/respond'
import { resolveAccess, resolveVisibleChannels } from '@/lib/server/access'
import { requireObjectId } from '@/lib/server/params'
import { getNoticeDetail } from '@/lib/server/queries/notice'

export const GET = withApi(async (request, context: RouteContext<'/api/notices/[id]'>) => {
  const { id } = await context.params
  const access = await resolveAccess(request)
  const channels = await resolveVisibleChannels(access)
  return getNoticeDetail(requireObjectId(id), 'public', channels)
}, { cacheControl: 'private, no-store' })
