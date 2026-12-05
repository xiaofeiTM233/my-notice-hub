// lib/server/queries/media.ts
import 'server-only'
import dbConnect from '@/lib/db'
import { Media, type IMedia } from '../models/media'
import { toMediaDto } from '../dto'
import type { MediaQueryInput } from '@/lib/shared/contracts/media'
import type { Paginated } from '@/lib/shared/contracts/common'
import type { MediaDto } from '@/lib/shared/types'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function listMedia(query: MediaQueryInput): Promise<Paginated<MediaDto>> {
  await dbConnect()
  const filter: Record<string, unknown> = {}
  if (query.q) filter.name = new RegExp(escapeRegExp(query.q), 'i')
  if (query.type) filter.type = query.type
  if (query.format) filter.format = query.format

  const [docs, total] = await Promise.all([
    Media.find(filter)
      .sort({ _id: -1 })
      .skip((query.page - 1) * query.pageSize)
      .limit(query.pageSize)
      .lean<IMedia[]>(),
    Media.countDocuments(filter),
  ])

  return {
    items: docs.map((doc) => toMediaDto(doc)),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}
