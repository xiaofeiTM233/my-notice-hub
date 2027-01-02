// components/site/VirtualList.tsx
'use client'
import { Button, Spin } from 'antd'
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

const OVERSCAN = 400
const LOAD_MORE_THRESHOLD = 320

interface VirtualListProps<T> {
  items: T[]
  itemKey: (item: T) => string
  renderItem: (item: T) => ReactNode
  layout?: 'grid' | 'stack'
  minColumnWidth?: number
  gap?: number
  estimateHeight: number
  onLoadMore?: () => void
  hasMore?: boolean
  loadingMore?: boolean
  moreError?: string | null
  onRetryMore?: () => void
}

interface VirtualRowProps {
  vkey: string
  top: number
  gap: number
  onHeight: (key: string, height: number) => void
  children: ReactNode
}

function VirtualRow({ vkey, top, gap, onHeight, children }: VirtualRowProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      const height = entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight
      onHeight(vkey, height)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [vkey, onHeight])

  return (
    <div ref={ref} className="virtual-row" style={{ top, paddingBottom: gap }} data-vkey={vkey}>
      {children}
    </div>
  )
}

// 跟随页面滚动做窗口化渲染，只保留可视区域与缓冲区的行，不额外套滚动容器。
export function VirtualList<T>({
  items,
  itemKey,
  renderItem,
  layout = 'stack',
  minColumnWidth = 272,
  gap = 16,
  estimateHeight,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
  moreError = null,
  onRetryMore,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [heights, setHeights] = useState<Map<string, number>>(() => new Map())
  const [viewport, setViewport] = useState({ scrollY: 0, height: 0, width: 0, top: 0 })

  const handleHeight = useCallback((key: string, height: number) => {
    setHeights((prev) => {
      const current = prev.get(key)
      if (current !== undefined && Math.abs(current - height) < 0.5) return prev
      const next = new Map(prev)
      next.set(key, height)
      return next
    })
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = () => {
      const rect = el.getBoundingClientRect()
      const next = {
        scrollY: window.scrollY,
        height: window.innerHeight,
        width: el.clientWidth,
        top: rect.top + window.scrollY,
      }
      setViewport((prev) =>
        prev.scrollY === next.scrollY &&
        prev.height === next.height &&
        prev.width === next.width &&
        prev.top === next.top
          ? prev
          : next,
      )
    }

    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const columns =
    layout === 'grid'
      ? Math.max(1, Math.floor((viewport.width + gap) / (minColumnWidth + gap)))
      : 1

  const rows = useMemo(() => {
    const count = Math.ceil(items.length / columns)
    const keys: string[] = []
    const tops: number[] = []
    const sizes: number[] = []
    let total = 0
    for (let index = 0; index < count; index += 1) {
      const baseKey = itemKey(items[index * columns])
      const key = columns > 1 ? `${baseKey}:${columns}` : baseKey
      const size = heights.get(key) ?? estimateHeight
      keys.push(key)
      tops.push(total)
      sizes.push(size)
      total += size
    }
    return { count, keys, tops, sizes, total }
  }, [items, columns, estimateHeight, itemKey, heights])

  const relTop = viewport.scrollY - viewport.top

  const startIndex = useMemo(() => {
    const target = relTop - OVERSCAN
    let low = 0
    let high = rows.count - 1
    let answer = rows.count
    while (low <= high) {
      const mid = (low + high) >> 1
      if (rows.tops[mid] + rows.sizes[mid] >= target) {
        answer = mid
        high = mid - 1
      } else {
        low = mid + 1
      }
    }
    return answer
  }, [rows, relTop])

  const endIndex = useMemo(() => {
    const target = relTop + viewport.height + OVERSCAN
    let low = 0
    let high = rows.count - 1
    let answer = 0
    while (low <= high) {
      const mid = (low + high) >> 1
      if (rows.tops[mid] <= target) {
        answer = mid + 1
        low = mid + 1
      } else {
        high = mid - 1
      }
    }
    return answer
  }, [rows, relTop, viewport.height])

  useEffect(() => {
    if (!onLoadMore || !hasMore || loadingMore) return
    if (relTop + viewport.height >= rows.total - LOAD_MORE_THRESHOLD) {
      onLoadMore()
    }
  }, [onLoadMore, hasMore, loadingMore, rows.total, relTop, viewport.height])

  const visibleRows: ReactNode[] = []
  for (let index = startIndex; index < endIndex; index += 1) {
    const rowItems =
      columns > 1 ? items.slice(index * columns, index * columns + columns) : [items[index]]
    visibleRows.push(
      <VirtualRow
        key={rows.keys[index]}
        vkey={rows.keys[index]}
        top={rows.tops[index]}
        gap={gap}
        onHeight={handleHeight}
      >
        {columns > 1 ? (
          <div
            className="virtual-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gap,
            }}
          >
            {rowItems.map((item) => (
              <Fragment key={itemKey(item)}>{renderItem(item)}</Fragment>
            ))}
          </div>
        ) : (
          renderItem(rowItems[0])
        )}
      </VirtualRow>,
    )
  }

  return (
    <div ref={containerRef} className="virtual-scroll">
      <div className="virtual-canvas" style={{ height: rows.total }}>
        {visibleRows}
      </div>
      {loadingMore ? (
        <div className="virtual-status" role="status">
          <Spin size="small" />
          <span>正在加载更多</span>
        </div>
      ) : null}
      {moreError ? (
        <div className="virtual-status">
          <Button size="small" onClick={onRetryMore}>
            加载失败，点击重试
          </Button>
        </div>
      ) : null}
      {!hasMore && !loadingMore && !moreError && items.length > 0 ? (
        <div className="virtual-status is-end">已加载全部公告</div>
      ) : null}
    </div>
  )
}
