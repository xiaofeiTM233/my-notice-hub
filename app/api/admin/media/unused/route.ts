// app/api/admin/media/unused/route.ts
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { withApi } from '@/lib/server/respond'
import { readJson } from '@/lib/server/params'
import { requireAdmin } from '@/lib/server/guard'
import { badRequest } from '@/lib/server/errors'
import { deleteUnusedMedia, scanUnusedMedia } from '@/lib/server/queries/media'

// 单批上限与参考实现一致，超出由调用方分批提交
const MAX_BATCH = 500

const deleteSchema = z.object({
  ids: z.array(z.string()).min(1).max(MAX_BATCH),
})

export const GET = withApi(async () => {
  await requireAdmin()
  return scanUnusedMedia()
})

export const DELETE = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const parsed = deleteSchema.safeParse(await readJson(request))
  if (!parsed.success) throw badRequest(`单批最多删除 ${MAX_BATCH} 条`)
  return deleteUnusedMedia(parsed.data.ids)
})
