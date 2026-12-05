// app/api/admin/media/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { readFormData, readFormFile } from '@/lib/server/params'
import { requireAdmin } from '@/lib/server/guard'
import { badRequest } from '@/lib/server/errors'
import { parseMediaQuery } from '@/lib/shared/contracts/media'
import { formatFromFilename, hashBuffer, saveMedia } from '@/lib/media'
import { toMediaDto } from '@/lib/server/dto'
import { listMedia } from '@/lib/server/queries/media'
import { UPLOAD_MAX_BYTES } from '@/lib/shared/constants'

export const GET = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const query = parseMediaQuery(request.nextUrl.searchParams)
  return listMedia(query)
})

export const POST = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const form = await readFormData(request)
  const file = readFormFile(form)

  if (file.size > UPLOAD_MAX_BYTES) {
    throw badRequest(`文件超过上限 ${Math.floor(UPLOAD_MAX_BYTES / 1024 / 1024)} MB`)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const format = formatFromFilename(file.name)
  const rawName = form.get('name')
  const rawAuthor = form.get('author')
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim().slice(0, 120) : file.name
  const authorName = typeof rawAuthor === 'string' ? rawAuthor.trim().slice(0, 60) : ''

  const media = await saveMedia({
    name,
    buffer,
    format,
    author: authorName ? { name: authorName } : undefined,
  })

  // 命中去重时返回已有媒体，前端提示“已存在同一文件”
  return { ...toMediaDto(media, buffer.length), deduped: media.hash === hashBuffer(buffer) }
})
