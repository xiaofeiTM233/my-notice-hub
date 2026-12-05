// app/api/media/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { parseMediaQuery } from '@/lib/shared/contracts/media'
import { listMedia } from '@/lib/server/queries/media'

export const GET = withApi(async (request: NextRequest) => {
  const query = parseMediaQuery(request.nextUrl.searchParams)
  return listMedia(query)
})
