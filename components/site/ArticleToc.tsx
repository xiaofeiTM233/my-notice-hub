// components/site/ArticleToc.tsx
'use client'
import { useEffect, useState } from 'react'
import type { MarkdownHeading } from '@/lib/shared/types'

// 与正文标题的 scroll-margin-top 取同一基准线，滚动时用它判断当前章节。
const ACTIVE_OFFSET = 88

export function ArticleToc({ headings }: { headings: MarkdownHeading[] }) {
  const [activeId, setActiveId] = useState(headings[0]?.id ?? '')

  useEffect(() => {
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((element): element is HTMLElement => element !== null)
    if (elements.length === 0) return

    let frame = 0

    const update = () => {
      frame = 0
      let current = elements[0].id
      for (const element of elements) {
        if (element.getBoundingClientRect().top > ACTIVE_OFFSET) break
        current = element.id
      }
      setActiveId(current)
    }

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    return () => {
      if (frame !== 0) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [headings])

  return (
    <aside className="detail-toc">
      <div className="detail-toc-title">目录</div>
      {headings.map((heading) => (
        <a
          key={heading.id}
          href={`#${heading.id}`}
          className={`toc-level-${heading.level}${heading.id === activeId ? ' active' : ''}`}
        >
          {heading.text}
        </a>
      ))}
    </aside>
  )
}
