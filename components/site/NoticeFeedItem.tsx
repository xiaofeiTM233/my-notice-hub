// components/site/NoticeFeedItem.tsx
import { PaperClipOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { MediaImage } from '@/components/common/MediaImage'
import { PRIORITY_LABEL } from '@/lib/shared/constants'
import { formatRelative } from '@/lib/shared/format'
import { channelGlyph, channelTone } from '@/lib/shared/notice-visual'
import type { NoticeSummaryDto } from '@/lib/shared/types'

export function NoticeFeedItem({ notice }: { notice: NoticeSummaryDto }) {
  const tone = channelTone(notice.channel)
  const authorName = notice.author?.name?.trim() || notice.channel

  return (
    <Link href={`/notices/${notice.id}`} className="feed-item">
      <span className={`avatar avatar-lg avatar-${tone}`} aria-hidden="true">
        {notice.author?.avatar ? (
          <MediaImage mediaId={notice.author.avatar} alt={authorName} fill sizes="40px" />
        ) : (
          channelGlyph(notice.channel)
        )}
      </span>

      <div className="feed-main">
        <div className="feed-head">
          <span className="feed-author">{authorName}</span>
          <span>{notice.channel}</span>
          <span className="dot-sep" aria-hidden="true" />
          <span>{formatRelative(notice.timestamp)}</span>
        </div>

        <h3 className="feed-title">{notice.title}</h3>
        {notice.summary ? <p className="feed-summary">{notice.summary}</p> : null}

        {notice.cover ? (
          <div className="feed-media">
            <MediaImage
              mediaId={notice.cover}
              alt={notice.title}
              fill
              sizes="(max-width: 900px) 100vw, 560px"
            />
          </div>
        ) : null}

        <div className="feed-foot">
          <span className={`priority-inline ${notice.priority}`}>
            <i className="dot" aria-hidden="true" />
            {PRIORITY_LABEL[notice.priority]}
          </span>
          {notice.entityCount > 0 ? (
            <span className="attach-inline">
              <PaperClipOutlined />
              {notice.entityCount} 个附件
            </span>
          ) : null}
          {notice.tags.map((tag) => (
            <span key={tag} className="feed-tag">
              #{tag}
            </span>
          ))}
        </div>
      </div>
    </Link>
  )
}
