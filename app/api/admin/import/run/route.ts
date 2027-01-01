// app/api/admin/import/run/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import { badRequest } from '@/lib/server/errors'
import { runAutoImport } from '@/lib/server/import/run'
import { importRunSchema } from '@/lib/shared/contracts/import'

export const POST = withApi(async (request: NextRequest) => {
  await requireAdmin()
  let raw: unknown = {}
  const text = await request.text()
  if (text.trim()) {
    try {
      raw = JSON.parse(text)
    } catch {
      throw badRequest('请求体不是合法 JSON')
    }
  }
  const input = importRunSchema.parse(raw)
  return runAutoImport({
    force: true,
    trigger: 'manual',
    adapterId: input.adapter,
    overrides: input.adapter
      ? {
          limit: input.limit,
          skipExisting: input.skipExisting,
          duplicate: input.duplicate,
        }
      : undefined,
  })
})
