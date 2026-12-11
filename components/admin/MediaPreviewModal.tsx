// components/admin/MediaPreviewModal.tsx
'use client'
import { Modal } from 'antd'
import { MediaImage } from '@/components/common/MediaImage'
import type { MediaDto } from '@/lib/shared/types'

const VIDEO_FORMAT = /^(mp4|webm|mov|m4v|ogv)$/

export function MediaPreviewModal({
  media,
  onClose,
}: {
  media: MediaDto | null
  onClose: () => void
}) {
  const isVideo = media ? VIDEO_FORMAT.test(media.format.toLowerCase()) : false

  return (
    <Modal
      title={media?.name || media?.format || '预览'}
      open={Boolean(media)}
      onCancel={onClose}
      footer={null}
      width={720}
    >
      {media ? (
        isVideo ? (
          <video src={`/api/media/${media.id}`} controls style={{ width: '100%' }} />
        ) : (
          <MediaImage
            mediaId={media.id}
            alt={media.name || media.format}
            width={1200}
            height={800}
            sizes="720px"
            className="media-preview-img"
          />
        )
      ) : null}
    </Modal>
  )
}
