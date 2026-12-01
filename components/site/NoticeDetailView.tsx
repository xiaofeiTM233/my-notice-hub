// components/site/NoticeDetailView.tsx
'use client'
import {
  ArrowLeftOutlined,
  CopyOutlined,
  DownloadOutlined,
  FileTextOutlined,
} from '@ant-design/icons'
import { App, Button, Tag } from 'antd'
import Link from 'next/link'
import { MediaImage } from '@/components/common/MediaImage'
import { ArticleToc } from '@/components/site/ArticleToc'
import { PRIORITY_LABEL, SITE_TIME_ZONE } from '@/lib/shared/constants'
import { formatDate } from '@/lib/shared/format'
import type { MarkdownHeading, NoticeDetailResponse } from '@/lib/shared/types'

interface NoticeDetailViewProps {
  notice: Omit<NoticeDetailResponse, 'body'>
  bodyHtml: string
  headings: MarkdownHeading[]
}

export function NoticeDetailView({ notice, bodyHtml, headings }: NoticeDetailViewProps) {
  const { message } = App.useApp()

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      message.success('链接已复制')
    } catch {
      message.warning('复制失败，请手动复制地址栏链接')
    }
  }

  return (
    <div className="site-container">
      <div className="breadcrumb-line">
        <Link href="/">
          <ArrowLeftOutlined /> 返回列表
        </Link>
      </div>

      <div className={headings.length > 0 ? 'detail-layout' : 'detail-layout single'}>
        <article className="detail-article">
          <h1 className="detail-title">{notice.title}</h1>

          <div className="detail-meta">
            <Tag variant="filled" color="blue">
              {notice.channel}
            </Tag>
            <span>{formatDate(notice.timestamp, true, SITE_TIME_ZONE)}</span>
            {notice.author?.name ? (
              <>
                <span className="meta-dot" aria-hidden />
                <span>{notice.author.name}</span>
              </>
            ) : null}
            <span className="meta-dot" aria-hidden />
            <span className="priority">
              <span className={`priority-dot ${notice.priority}`} aria-hidden />
              {PRIORITY_LABEL[notice.priority]}
            </span>
            <Button type="text" size="small" icon={<CopyOutlined />} onClick={copyLink}>
              复制链接
            </Button>
          </div>

          {notice.cover ? (
            <div className="detail-cover">
              <MediaImage mediaId={notice.cover} alt={notice.title} fill sizes="800px" />
            </div>
          ) : null}

          <div className="rich-content" dangerouslySetInnerHTML={{ __html: bodyHtml }} />

          {notice.attachments.length > 0 ? (
            <section className="detail-section">
              <h2 className="detail-section-title">附件</h2>
              <div className="attachment-list">
                {notice.attachments.map((item) => (
                  <a
                    key={item.id}
                    className="attachment-item"
                    href={`/api/media/${item.id}?download=1`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <FileTextOutlined />
                    <span className="attachment-name">{item.name || `附件.${item.format}`}</span>
                    <DownloadOutlined />
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          {notice.tags.length > 0 ? (
            <section className="detail-section">
              <h2 className="detail-section-title">标签</h2>
              <div className="detail-tags">
                {notice.tags.map((tag) => (
                  <Tag key={tag} variant="filled">
                    #{tag}
                  </Tag>
                ))}
              </div>
            </section>
          ) : null}

          <div className="prev-next">
            {notice.prev ? (
              <Link className="prev-next-item" href={`/notices/${notice.prev.id}`}>
                <span>上一篇</span>
                <span className="prev-next-title">{notice.prev.title}</span>
              </Link>
            ) : null}
            {notice.next ? (
              <Link className="prev-next-item next" href={`/notices/${notice.next.id}`}>
                <span>下一篇</span>
                <span className="prev-next-title">{notice.next.title}</span>
              </Link>
            ) : null}
          </div>
        </article>

        {headings.length > 0 ? <ArticleToc headings={headings} /> : null}
      </div>
    </div>
  )
}
