// app/api/media/[id]/route.ts
import type { NextRequest } from 'next/server'
import dbConnect from '@/lib/db'
import { withApi } from '@/lib/server/respond'
import { requireObjectId } from '@/lib/server/params'
import { notFound } from '@/lib/server/errors'
import { getMediaProxyConfig, readMedia } from '@/lib/media'
import { Media, type IMedia } from '@/lib/server/models/media'
import { toMediaDto } from '@/lib/server/dto'
import { buildMediaProxyUrl } from '@/lib/shared/media-proxy'

function buildHeaders(
  media: IMedia,
  mediaId: string,
  length: number,
  download: boolean,
  mime: string,
): Headers {
  const filename = media.name || `media-${mediaId}.${media.format}`
  const disposition = download
    ? `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
    : 'inline'

  return new Headers({
    'Content-Type': mime,
    'Content-Length': String(length),
    'Content-Disposition': disposition,
    ETag: `"m-${mediaId}"`,
    'Cache-Control':
      media.type === 'url' ? 'public, max-age=3600' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'",
  })
}

async function loadMedia(mediaId: string) {
  await dbConnect()
  const media = await Media.findById(mediaId).lean<IMedia | null>()
  if (!media) throw notFound('媒体不存在')
  return media
}

// 反代不转发 referer，带防盗链校验的图床仍由原代理读取，避免 403。
async function resolveProxyUrl(media: IMedia): Promise<string | null> {
  if (media.type !== 'url' || media.referer) return null
  return buildMediaProxyUrl(await getMediaProxyConfig(), media.src)
}

function buildProxyRedirect(proxyUrl: string | null): Response | null {
  if (!proxyUrl) return null

  return new Response(null, {
    status: 302,
    headers: {
      Location: proxyUrl,
      'Cache-Control': 'public, max-age=300, s-maxage=600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export const GET = withApi(
  async (request: NextRequest, context: RouteContext<'/api/media/[id]'>) => {
    const { id } = await context.params
    const mediaId = requireObjectId(id)
    const media = await loadMedia(mediaId)
    const params = request.nextUrl.searchParams
    if (params.get('info') === '1') return toMediaDto(media)
    const download = params.get('download') === '1'
    const raw = params.get('raw') === '1'
    const proxyUrl = await resolveProxyUrl(media)
    if (!download && !raw) {
      const redirect = buildProxyRedirect(proxyUrl)
      if (redirect) return redirect
    }

    const etag = `"m-${mediaId}"`

    if (request.headers.get('if-none-match') === etag) {
      const cacheControl =
        media.type === 'url' ? 'public, max-age=3600' : 'public, max-age=31536000, immutable'
      return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': cacheControl } })
    }

    const { buffer, mime } = await readMedia(media, proxyUrl)

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: buildHeaders(media, mediaId, buffer.length, download, mime),
    })
  },
)

export const HEAD = withApi(
  async (request: NextRequest, context: RouteContext<'/api/media/[id]'>) => {
    const { id } = await context.params
    const mediaId = requireObjectId(id)
    const media = await loadMedia(mediaId)
    const download = request.nextUrl.searchParams.get('download') === '1'
    const raw = request.nextUrl.searchParams.get('raw') === '1'
    const proxyUrl = await resolveProxyUrl(media)
    if (!download && !raw) {
      const redirect = buildProxyRedirect(proxyUrl)
      if (redirect) return redirect
    }

    const { buffer, mime } = await readMedia(media, proxyUrl)

    return new Response(null, {
      status: 200,
      headers: buildHeaders(media, mediaId, buffer.length, download, mime),
    })
  },
)
