// lib/server/queries/media.ts
import 'server-only'
import { Types } from 'mongoose'
import dbConnect from '@/lib/db'
import { Media, type IMedia } from '../models/media'
import { toMediaDto } from '../dto'
import { findMediaReferences } from './notice'
import { removeMedia } from '@/lib/media'
import { type MediaSortField, type MediaQueryInput } from '@/lib/shared/contracts/media'
import type { Paginated } from '@/lib/shared/contracts/common'
import type { MediaDto } from '@/lib/shared/types'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SORT_KEYS: Record<MediaSortField, string> = {
  id: '_id',
  name: 'name',
  author: 'author.name',
  type: 'type',
  format: 'format',
}

export async function listMedia(
  query: MediaQueryInput,
  excludedIds: string[] = [],
): Promise<Paginated<MediaDto>> {
  await dbConnect()
  const filter: Record<string, unknown> = {}
  const objectIds = excludedIds
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id))
  // 只按文章显式引用屏蔽；正文内嵌图片由文章可见性单独保证
  if (objectIds.length) filter._id = { $nin: objectIds }
  if (query.q) {
    // 搜索同时命中名称、作者与源地址；24 位十六进制串额外按 ObjectId 精确匹配
    const pattern = new RegExp(escapeRegExp(query.q), 'i')
    const conditions: Record<string, unknown>[] = [
      { name: pattern },
      { 'author.name': pattern },
      { src: pattern },
    ]
    if (/^[0-9a-f]{24}$/i.test(query.q)) {
      conditions.push({ _id: new Types.ObjectId(query.q) })
    }
    filter.$or = conditions
  }
  if (query.type?.length) filter.type = { $in: query.type }
  if (query.format?.length) filter.format = { $in: query.format }

  // 同值记录再按 _id 排序，避免翻页时次序抖动
  const direction: 1 | -1 = query.order === 'asc' ? 1 : -1
  const sortClause: Record<string, 1 | -1> = { _id: -1 }
  if (query.sort) {
    sortClause[SORT_KEYS[query.sort]] = direction
    sortClause._id = direction
  }

  const [docs, total] = await Promise.all([
    Media.find(filter)
      .sort(sortClause)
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

// 扫描未被任何公告引用的媒体；正文图片同样算引用，只能逐条比对
export async function scanUnusedMedia(
  concurrency = 20,
): Promise<{ total: number; items: MediaDto[] }> {
  await dbConnect()
  const docs = await Media.find({}).lean<IMedia[]>()
  const items: MediaDto[] = []

  for (let start = 0; start < docs.length; start += concurrency) {
    const batch = docs.slice(start, start + concurrency)
    const refs = await Promise.all(
      batch.map((doc) => findMediaReferences(String(doc._id))),
    )
    batch.forEach((doc, index) => {
      if (refs[index].length === 0) items.push(toMediaDto(doc))
    })
  }

  return { total: docs.length, items }
}

// 删除前逐条复查引用，扫描与删除之间新增的引用不会被误删
export async function deleteUnusedMedia(
  ids: string[],
): Promise<{ deletedIds: string[]; failed: Array<{ id: string; error: string }> }> {
  await dbConnect()
  const deletedIds: string[] = []
  const failed: Array<{ id: string; error: string }> = []

  for (const id of ids) {
    try {
      if (!/^[0-9a-f]{24}$/i.test(id)) {
        failed.push({ id, error: '媒体 id 不合法' })
        continue
      }
      const media = await Media.findById(id).lean<IMedia | null>()
      if (!media) {
        deletedIds.push(id)
        continue
      }
      const refs = await findMediaReferences(id)
      if (refs.length > 0) {
        failed.push({ id, error: `仍被 ${refs.length} 篇公告引用` })
        continue
      }
      await removeMedia(media)
      await Media.deleteOne({ _id: media._id })
      deletedIds.push(id)
    } catch (error) {
      failed.push({ id, error: error instanceof Error ? error.message : '删除失败' })
    }
  }

  return { deletedIds, failed }
}
