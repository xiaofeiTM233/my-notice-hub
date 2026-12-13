// app/api/admin/access/keys/[id]/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import { readJson, requireObjectId } from '@/lib/server/params'
import { ApiKey, type IApiKey } from '@/lib/server/models/api-key'
import { toApiKeyDto } from '@/lib/server/dto'
import { badRequest } from '@/lib/server/errors'
import { apiKeyUpdateSchema } from '@/lib/shared/contracts/access'
import dbConnect from '@/lib/db'

export const PATCH = withApi(
  async (request: NextRequest, context: RouteContext<'/api/admin/access/keys/[id]'>) => {
    await requireAdmin()
    const { id } = await context.params
    const patch = apiKeyUpdateSchema.parse(await readJson(request))

    const set: Record<string, unknown> = { updatedAt: Math.floor(Date.now() / 1000) }
    const unset: Record<string, unknown> = {}
    if (patch.name !== undefined) set.name = patch.name
    if (patch.permission !== undefined) set.permission = patch.permission
    if (patch.channelMode !== undefined) set.channelMode = patch.channelMode
    if (patch.channels !== undefined) set.channels = [...new Set(patch.channels)]
    if (patch.enabled !== undefined) set.enabled = patch.enabled
    if (patch.expiresAt === null) unset.expiresAt = ''
    else if (patch.expiresAt !== undefined) set.expiresAt = patch.expiresAt

    await dbConnect()
    const doc = await ApiKey.findByIdAndUpdate(
      requireObjectId(id),
      {
        $set: set,
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
      { returnDocument: 'after' },
    ).lean<IApiKey | null>()
    if (!doc) throw badRequest('API 密钥不存在')
    return toApiKeyDto(doc)
  },
)

export const DELETE = withApi(
  async (_request, context: RouteContext<'/api/admin/access/keys/[id]'>) => {
    await requireAdmin()
    const { id } = await context.params
    await dbConnect()
    const result = await ApiKey.deleteOne({ _id: requireObjectId(id) })
    if ((result.deletedCount ?? 0) === 0) throw badRequest('API 密钥不存在')
    return { deleted: true }
  },
)
