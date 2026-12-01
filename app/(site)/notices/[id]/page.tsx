// app/(site)/notices/[id]/page.tsx
import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { NoticeDetailView } from '@/components/site/NoticeDetailView'
import { isApiError } from '@/lib/server/errors'
import { renderNoticeBody } from '@/lib/server/markdown'
import { getNoticeDetail } from '@/lib/server/queries/notice'

const OBJECT_ID = /^[0-9a-fA-F]{24}$/

// 详情页直接读库，不再自调用公开 API；metadata 与正文共用同一次查询结果。
const loadNotice = cache(async (id: string) => {
  // 正文随时会被改写，显式声明请求期渲染，避免预渲染阶段把读库结果固化成外壳。
  await connection()

  if (!OBJECT_ID.test(id)) notFound()

  try {
    return await getNoticeDetail(id, 'public')
  } catch (error) {
    if (isApiError(error) && error.code === 'NOT_FOUND') notFound()
    throw error
  }
})

export async function generateMetadata({ params }: PageProps<'/notices/[id]'>): Promise<Metadata> {
  const { id } = await params
  const notice = await loadNotice(id)

  return { title: notice.title, description: notice.summary || undefined }
}

export default async function NoticePage({ params }: PageProps<'/notices/[id]'>) {
  const { id } = await params
  const { body, ...notice } = await loadNotice(id)
  const { html, headings } = renderNoticeBody(body, notice.bodyFormat)

  return <NoticeDetailView notice={notice} bodyHtml={html} headings={headings} />
}
