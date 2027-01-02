// components/site/NoticeCard.tsx
import { PaperClipOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { MediaImage } from '@/components/common/MediaImage'
import { PRIORITY_LABEL } from '@/lib/shared/constants'
import { formatRelative } from '@/lib/shared/format'
import { channelGlyph, channelTone } from '@/lib/shared/notice-visual'
import type { NoticeSummaryDto } from '@/lib/shared/types'

const CARD_TAG_LIMIT = 2

export function NoticeCard({ notice }: { notice: NoticeSummaryDto }) {
  const tone = channelTone(notice.channel)
  const authorName = notice.author?.name?.trim() || notice.channel
  const tags = notice.tags.slice(0, CARD_TAG_LIMIT)

  return (
    <Link href={`/notices/${notice.id}`} className="notice-card">
      <div className="card-cover">
        {notice.cover ? (
          <MediaImage
            mediaId={notice.cover}
            alt={notice.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px"
          />
        ) : (
          <div className={`cover-art cover-${tone}`} aria-hidden="true">
            <span className="cover-glyph">{channelGlyph(notice.channel)}</span>
          </div>
        )}
        <div className="cover-badges">
          <span className={`badge badge-priority ${notice.priority}`}>
            <i className="dot" aria-hidden="true" />
            {PRIORITY_LABEL[notice.priority]}
          </span>
          <span className="badge badge-channel">{notice.channel}</span>
        </div>
      </div>

      <div className="card-body">
        <h3 className="card-title">{notice.title}</h3>
        <p className="card-summary">{notice.summary || '暂无摘要'}</p>
        {tags.length > 0 ? (
          <div className="card-tags">
            {tags.map((tag) => (
              <span key={tag} className="card-tag">
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
        <div className="card-foot">
          <span className={`avatar avatar-${tone}`} aria-hidden="true">
            {notice.author?.avatar ? (
              <MediaImage mediaId={notice.author.avatar} alt={authorName} fill sizes="22px" />
            ) : (
              channelGlyph(notice.channel)
            )}
          </span>
          <span className="author">{authorName}</span>
          <span className="dot-sep" aria-hidden="true" />
          <span>{formatRelative(notice.timestamp)}</span>
          {notice.entityCount > 0 ? (
            <span className="attach">
              <PaperClipOutlined />
              {notice.entityCount}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  )
}
