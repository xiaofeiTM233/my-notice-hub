// components/common/MediaImage.tsx
'use client'
import Image from 'next/image'
import { useState } from 'react'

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

  if (!mediaId || failed) {
    return (
      <div className={className ? `${className} media-fallback` : 'media-fallback'} aria-hidden>
        <span>{(alt.trim() || '·').slice(0, 1)}</span>
      </div>
    )
  }

  // raw=1 让路由跳过外链 302，next/image 优化器才能拿到字节并转成 WebP。
  const src = `/api/media/${mediaId}?raw=1`

  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? '(max-width: 768px) 100vw, 420px'}
        className={className}
        quality={75}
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
      onError={() => setFailed(true)}
    />
  )
}
