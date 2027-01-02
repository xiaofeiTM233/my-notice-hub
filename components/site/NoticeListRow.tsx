// components/site/NoticeListRow.tsx
import { PaperClipOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { MediaImage } from '@/components/common/MediaImage'
import { PRIORITY_LABEL } from '@/lib/shared/constants'
import { formatRelative } from '@/lib/shared/format'
import { channelGlyph, channelTone } from '@/lib/shared/notice-visual'
import type { NoticeSummaryDto } from '@/lib/shared/types'

const ROW_TAG_LIMIT = 2

export function NoticeListRow({ notice }: { notice: NoticeSummaryDto }) {
  const tone = channelTone(notice.channel)
  const authorName = notice.author?.name?.trim() || notice.channel
  const tags = notice.tags.slice(0, ROW_TAG_LIMIT)

  return (
    <Link href={`/notices/${notice.id}`} className="notice-row">
      <div className="row-thumb">
        {notice.cover ? (
          <MediaImage mediaId={notice.cover} alt={notice.title} fill sizes="150px" />
        ) : (
          <div className={`cover-art cover-${tone}`} aria-hidden="true">
            <span className="cover-glyph">{channelGlyph(notice.channel)}</span>
          </div>
        )}
      </div>

      <div className="row-main">
        <div className="row-head">
          <h3 className="row-title">{notice.title}</h3>
          <span className={`priority-inline ${notice.priority}`}>
            <i className="dot" aria-hidden="true" />
            {PRIORITY_LABEL[notice.priority]}
          </span>
        </div>
        <p className="row-summary">{notice.summary || '暂无摘要'}</p>
        <div className="row-meta">
          <span className="channel-chip">{notice.channel}</span>
          <span>{authorName}</span>
          <span className="dot-sep" aria-hidden="true" />
          <span>{formatRelative(notice.timestamp)}</span>
          {notice.entityCount > 0 ? (
            <span className="attach-inline">
              <PaperClipOutlined />
              {notice.entityCount} 个附件
            </span>
          ) : null}
          {tags.length > 0 ? (
            <span className="row-tags">{tags.map((tag) => `#${tag}`).join(' ')}</span>
          ) : null}
        </div>
      </div>
    </Link>
  )
}
