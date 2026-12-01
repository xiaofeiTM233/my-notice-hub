// lib/server/markdown.ts
import 'server-only'
import MarkdownIt from 'markdown-it'
import type { MarkdownHeading, RenderedNoticeBody } from '@/lib/shared/types'

// 解析选项与 md-editor-rt 预览保持一致：源码里的原始 HTML 不当标签解析，单换行渲染为换行。
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true })

const ILLEGAL_SLUG_CHARS = /[^\p{L}\p{N}\s-]/gu

function toSlug(text: string, fallback: string): string {
  const slug = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(ILLEGAL_SLUG_CHARS, '')
    .trim()
    .replace(/\s+/g, '-')
  return slug || fallback
}

// 标题锚点由服务端生成，目录链接与正文标题必须指向同一个 id；同名标题按出现顺序追加序号。
markdown.core.ruler.push('notice_heading_anchor', (state) => {
  const headings: MarkdownHeading[] = []
  const used = new Map<string, number>()

  state.tokens.forEach((token, index) => {
    if (token.type !== 'heading_open') return

    const inline = state.tokens[index + 1]
    const text = (inline?.children ?? [])
      .filter((child) => child.type === 'text' || child.type === 'code_inline')
      .map((child) => child.content)
      .join('')
      .trim()

    const base = toSlug(text, `section-${headings.length + 1}`)
    const repeat = used.get(base) ?? 0
    used.set(base, repeat + 1)

    const id = repeat === 0 ? base : `${base}-${repeat + 1}`
    token.attrSet('id', id)

    const level = Number(token.tag.slice(1))
    if (level <= 4) headings.push({ id, text: text || `第 ${headings.length + 1} 节`, level })
  })

  state.env.headings = headings
})

// HTML 正文已在 DTO 层按白名单净化；Markdown 在这里渲染成静态 HTML，让响应直接带全文。
export function renderNoticeBody(body: string, bodyFormat: 'markdown' | 'html'): RenderedNoticeBody {
  if (bodyFormat === 'html') return { html: body, headings: [] }

  const env: { headings?: MarkdownHeading[] } = {}
  const html = markdown.render(body, env)
  return { html, headings: env.headings ?? [] }
}
