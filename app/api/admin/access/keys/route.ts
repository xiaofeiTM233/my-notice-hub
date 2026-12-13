// app/api/admin/access/keys/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import { readJson } from '@/lib/server/params'
import { generateApiKey } from '@/lib/server/access'
import { ApiKey, type IApiKey } from '@/lib/server/models/api-key'
import { toApiKeyDto } from '@/lib/server/dto'
import { apiKeyCreateSchema } from '@/lib/shared/contracts/access'
import dbConnect from '@/lib/db'

export const POST = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const input = apiKeyCreateSchema.parse(await readJson(request))
  const { key, prefix, hash } = generateApiKey()
  const now = Math.floor(Date.now() / 1000)

  await dbConnect()
  const doc = await ApiKey.create({
    name: input.name,
    prefix,
    hash,
    permission: input.permission,
    channelMode: input.channelMode,
    channels: input.channels,
    enabled: input.enabled,
    expiresAt: input.expiresAt ?? undefined,
    createdAt: now,
    updatedAt: now,
  })

  return { ...toApiKeyDto(doc.toObject() as IApiKey), key }
})
