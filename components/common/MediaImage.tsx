// components/common/MediaImage.tsx
'use client'
import Image from 'next/image'
import { useState } from 'react'
import { useSiteConfig } from '@/components/providers/SiteConfigProvider'

interface MediaImageProps {
  mediaId?: string | null
  alt: string
  fill?: boolean
  width?: number
  height?: number
  className?: string
  sizes?: string
}

export function MediaImage({
  mediaId,
  alt,
  fill,
  width,
  height,
  className,
  sizes,
}: MediaImageProps) {
  const [failed, setFailed] = useState(false)
  const { imageMode } = useSiteConfig()
  const useCacher = imageMode === 'cacher'

  if (!mediaId || failed) {
    return (
      <div className={className ? `${className} media-fallback` : 'media-fallback'} aria-hidden>
        <span>{(alt.trim() || '·').slice(0, 1)}</span>
      </div>
    )
  }

  // 头像等字段可能直接存外链或 data URI，外链值不经媒体路由
  const isDirect = /^(https?:\/\/|data:|\/)/i.test(mediaId)
  const src = isDirect ? mediaId : useCacher ? `/api/media/${mediaId}` : `/api/media/${mediaId}?raw=1`

  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? '(max-width: 768px) 100vw, 420px'}
        className={className}
        quality={75}
        unoptimized={useCacher}
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width ?? 160}
      height={height ?? 100}
      className={className}
      quality={75}
      unoptimized={useCacher}
      onError={() => setFailed(true)}
    />
  )
}
