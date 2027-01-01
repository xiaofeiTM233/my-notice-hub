// app/api/admin/media/upload/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { readFormData, readFormFile } from '@/lib/server/params'
import { requireAdmin } from '@/lib/server/guard'
import { formatFromFilename, findMediaByHash, hashBuffer, storeMediaBuffer } from '@/lib/media'
import { mediaTypeSchema } from '@/lib/shared/contracts/media'
import { badRequest } from '@/lib/server/errors'
import { toMediaDto } from '@/lib/server/dto'

// 供表单先上传取回源地址，记录由后续保存动作创建
export const POST = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const form = await readFormData(request)
  const file = readFormFile(form)
  const buffer = Buffer.from(await file.arrayBuffer())
  const format = formatFromFilename(file.name)

  // 同内容已存在时直接复用，避免表单再存一份字节
  const existing = await findMediaByHash(hashBuffer(buffer))
  if (existing) {
    return {
      ...toMediaDto(existing),
      src: existing.src,
      name: existing.name ?? file.name,
      deduped: true,
    }
  }

  const rawProvider = form.get('provider')
  const parsedProvider =
    typeof rawProvider === 'string' && rawProvider ? mediaTypeSchema.safeParse(rawProvider) : null
  if (parsedProvider && !parsedProvider.success) throw badRequest('不支持的存储类型')

  const stored = await storeMediaBuffer({
    name: file.name,
    buffer,
    format,
    type: parsedProvider?.success ? parsedProvider.data : undefined,
  })
  return {
    src: stored.src,
    format: stored.format,
    name: stored.name,
    type: stored.type,
    size: stored.size,
    deduped: false,
  }
})
