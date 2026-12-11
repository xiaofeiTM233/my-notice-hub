// app/api/admin/media/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { readFormData, readFormFile } from '@/lib/server/params'
import { requireAdmin } from '@/lib/server/guard'
import { badRequest } from '@/lib/server/errors'
import { parseMediaQuery, mediaLinkCreateSchema } from '@/lib/shared/contracts/media'
import { formatFromFilename, hashBuffer, saveMedia } from '@/lib/media'
import { toMediaDto } from '@/lib/server/dto'
import { listMedia } from '@/lib/server/queries/media'
import { Media } from '@/lib/server/models/media'
import { UPLOAD_MAX_BYTES } from '@/lib/shared/constants'
import { readJson } from '@/lib/server/params'

export const GET = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const query = parseMediaQuery(request.nextUrl.searchParams)
  return listMedia(query)
})

export const POST = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const contentType = request.headers.get('content-type') ?? ''

  // 表单上传后只传回源地址，其余类型由服务端自行推导
  if (contentType.includes('application/json')) {
    const input = mediaLinkCreateSchema.parse(await readJson(request))
    const fallbackFormat = input.format || formatFromFilename(input.src.split('?')[0]) || 'bin'
    const media = await Media.create({
      type: input.type,
      src: input.src,
      format: fallbackFormat.toLowerCase(),
      name: input.name,
      author: input.author,
    })
    return toMediaDto(media.toObject())
  }

  const form = await readFormData(request)
  const file = readFormFile(form)

  if (file.size > UPLOAD_MAX_BYTES) {
    throw badRequest(`文件超过上限 ${Math.floor(UPLOAD_MAX_BYTES / 1024 / 1024)} MB`)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const format = formatFromFilename(file.name)
  const rawName = form.get('name')
  const rawAuthor = form.get('author')
  const rawAvatar = form.get('avatar')
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim().slice(0, 120) : file.name
  const authorName = typeof rawAuthor === 'string' ? rawAuthor.trim().slice(0, 60) : ''
  const authorAvatar = typeof rawAvatar === 'string' ? rawAvatar.trim() : ''

  const media = await saveMedia({
    name,
    buffer,
    format,
    author: authorName || authorAvatar ? { name: authorName || undefined, avatar: authorAvatar || undefined } : undefined,
  })

  // 命中去重时返回已有媒体，前端提示“已存在同一文件”
  return { ...toMediaDto(media, buffer.length), deduped: media.hash === hashBuffer(buffer) }
})
