// components/site/NoticeBrowser.tsx
'use client'
import {
  FileTextOutlined,
  InboxOutlined,
  SearchOutlined,
  VerticalAlignBottomOutlined,
} from '@ant-design/icons'
import { Button, Input, Segmented } from 'antd'
import type { InputRef } from 'antd'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { FilterPanel } from '@/components/site/FilterPanel'
import { NoticeCard } from '@/components/site/NoticeCard'
import { NoticeFeedItem } from '@/components/site/NoticeFeedItem'
import { NoticeListRow } from '@/components/site/NoticeListRow'
import { PaginationBar } from '@/components/site/PaginationBar'
import { ViewSwitch } from '@/components/site/ViewSwitch'
import { VirtualList } from '@/components/site/VirtualList'
import { useApiQuery } from '@/hooks/useApiQuery'
import { useInfiniteQuery } from '@/hooks/useInfiniteQuery'
import { useNoticeFilters } from '@/hooks/useNoticeFilters'
import { useUIStore } from '@/lib/client/stores/ui'
import { toRequestParams } from '@/lib/shared/notice-query'
import type { NoticeSort } from '@/lib/shared/notice-query'
import type { Paginated } from '@/lib/shared/contracts/common'
import type { ChannelStat, NoticeSummaryDto, TagStat } from '@/lib/shared/types'

const SEARCH_DEBOUNCE_MS = 300
const SEARCH_KBD_MAC = '⌘K'
const SEARCH_KBD_DEFAULT = 'Ctrl K'

const subscribeKbd = () => () => {}

function getKbdLabel(): string {
  return /Mac|iPhone|iPad/.test(navigator.platform || '') ? SEARCH_KBD_MAC : SEARCH_KBD_DEFAULT
}

export function NoticeBrowser() {
  const { query, apply, reset, filtered } = useNoticeFilters()
  const view = useUIStore((state) => state.noticeView)
  const setView = useUIStore((state) => state.setNoticeView)
  const infiniteMode = useUIStore((state) => state.noticeInfinite)
  const setInfiniteMode = useUIStore((state) => state.setNoticeInfinite)

  const { data: channels } = useApiQuery<ChannelStat[]>('/api/channels')
  const { data: tags } = useApiQuery<TagStat[]>('/api/tags', { limit: 100 })

  const paged = useApiQuery<Paginated<NoticeSummaryDto>>(
    infiniteMode ? null : '/api/notices',
    toRequestParams(query),
  )
  const infiniteParams = toRequestParams(query)
  delete infiniteParams.page
  const noticeKey = useCallback((notice: NoticeSummaryDto) => notice.id, [])
  const infinite = useInfiniteQuery<NoticeSummaryDto>(
    infiniteMode ? '/api/notices' : null,
    infiniteParams,
    query.pageSize,
    noticeKey,
  )

  const items = infiniteMode ? infinite.items : (paged.data?.items ?? [])
  const total = infiniteMode ? infinite.total : (paged.data?.total ?? 0)
  const loading = infiniteMode ? infinite.loading : paged.loading
  const error = infiniteMode ? infinite.error : paged.error
  const refresh = infiniteMode ? infinite.refresh : paged.refresh
  const channelList = channels ?? []
  const tagList = tags ?? []
  const totalNotices = channelList.reduce((sum, item) => sum + item.count, 0)

  const [keyword, setKeyword] = useState(query.q)
  const [syncedQ, setSyncedQ] = useState(query.q)
  const searchRef = useRef<InputRef>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const kbdLabel = useSyncExternalStore(subscribeKbd, getKbdLabel, () => SEARCH_KBD_MAC)

  // 地址栏变化（如重置）时把输入框同步回同一关键词，保持搜索框与列表一致。
  if (syncedQ !== query.q) {
    setSyncedQ(query.q)
    setKeyword(query.q)
  }

  const hasFilters =
    query.channel.length > 0 ||
    query.priority.length > 0 ||
    query.tag.length > 0 ||
    query.q.trim().length > 0 ||
    Boolean(query.from) ||
    Boolean(query.to)

  // 输入时做防抖再写入地址栏，避免每次按键都触发列表请求。
  useEffect(() => {
    const trimmed = keyword.trim()
    if (trimmed === query.q) return
    const timer = window.setTimeout(() => apply({ q: trimmed }), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [keyword, query.q, apply])

  // 频道胶囊单行横向滚动，桌面端把竖向滚轮转成横向滚动。
  useEffect(() => {
    const el = tabsRef.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      event.preventDefault()
      el.scrollLeft += event.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = Boolean(
        target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      )
      const focusSearch =
        event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')
      if (!typing && focusSearch) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape' && document.activeElement === searchRef.current?.input) {
        searchRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const selectChannel = (key: string) => {
    apply({ channel: key === 'all' ? [] : [key] })
  }

  const virtualKey = useCallback(
    (notice: NoticeSummaryDto) => `${view}:${notice.id}`,
    [view],
  )

  const renderVirtualItem = useCallback(
    (notice: NoticeSummaryDto) => {
      if (view === 'list') return <NoticeListRow notice={notice} />
      if (view === 'feed') return <NoticeFeedItem notice={notice} />
      return <NoticeCard notice={notice} />
    },
    [view],
  )

  const renderItems = () => {
    if (infiniteMode) {
      return (
        <VirtualList
          key={view}
          items={items}
          itemKey={virtualKey}
          renderItem={renderVirtualItem}
          layout={view === 'card' ? 'grid' : 'stack'}
          minColumnWidth={272}
          gap={view === 'card' ? 20 : view === 'list' ? 10 : 14}
          estimateHeight={view === 'card' ? 380 : view === 'list' ? 130 : 320}
          onLoadMore={infinite.loadMore}
          hasMore={infinite.hasMore}
          loadingMore={infinite.loadingMore}
          moreError={infinite.moreError?.message ?? null}
          onRetryMore={infinite.loadMore}
        />
      )
    }

    if (view === 'list') {
      return (
        <div className="notice-rows">
          {items.map((notice) => (
            <NoticeListRow key={notice.id} notice={notice} />
          ))}
        </div>
      )
    }

    if (view === 'feed') {
      return (
        <div className="notice-feed">
          {items.map((notice) => (
            <NoticeFeedItem key={notice.id} notice={notice} />
          ))}
        </div>
      )
    }

    return (
      <div className="notice-grid">
        {items.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} />
        ))}
      </div>
    )
  }

  return (
    <div className="site-container">
      <section className="hero" aria-label="站点概览">
        <div className="hero-orbit" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-main">
            <p className="hero-eyebrow">
              <span className="dot" aria-hidden="true" />
              NOTICE HUB · 公告聚合
            </p>
            <h1 className="hero-title">全部公告</h1>
            <p className="hero-desc">聚合各频道的最新公告，按频道、优先级与时间快速定位。</p>

            <label className="hero-search">
              <SearchOutlined className="search-icon" />
              <Input
                ref={searchRef}
                variant="borderless"
                value={keyword}
                placeholder="搜索标题或摘要…"
                autoComplete="off"
                aria-label="搜索公告"
                onChange={(event) => setKeyword(event.target.value)}
                onPressEnter={() => apply({ q: keyword.trim() })}
              />
              <kbd className="search-kbd">{kbdLabel}</kbd>
            </label>

            <div ref={tabsRef} className="channel-tabs" role="group" aria-label="频道筛选">
              <button
                type="button"
                className={`channel-tab${query.channel.length === 0 ? ' is-active' : ''}`}
                onClick={() => selectChannel('all')}
                aria-pressed={query.channel.length === 0}
              >
                全部
                <span className="count">{totalNotices}</span>
              </button>
              {channelList.map((item) => {
                const active = query.channel.includes(item.channel)
                return (
                  <button
                    key={item.channel}
                    type="button"
                    className={`channel-tab${active ? ' is-active' : ''}`}
                    onClick={() => selectChannel(item.channel)}
                    aria-pressed={active}
                  >
                    {item.channel}
                    <span className="count">{item.count}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="hero-stats">
            <div className="stat">
              <span className="stat-value">{totalNotices}</span>
              <span className="stat-label">公告总数</span>
            </div>
            <div className="stat">
              <span className="stat-value">{channelList.length}</span>
              <span className="stat-label">频道</span>
            </div>
            <div className="stat">
              <span className="stat-value">{tagList.length}</span>
              <span className="stat-label">标签</span>
            </div>
          </div>
        </div>
      </section>

      <div className="browse-layout">
        <FilterPanel query={query} tags={tagList} onChange={apply} onReset={reset} />

        <section className="results" aria-live="polite">
          <div className="results-toolbar">
            <div className="result-count">
              共 <strong>{total}</strong> 条公告
            </div>
            <div className="toolbar-actions">
              <Segmented
                className="sort-switch"
                aria-label="排序"
                value={query.sort}
                onChange={(value) => apply({ sort: value as NoticeSort })}
                options={[
                  { value: 'newest', label: '最新优先' },
                  { value: 'oldest', label: '最早优先' },
                ]}
              />
              <ViewSwitch value={view} onChange={setView} />
              <Segmented
                className="scroll-switch"
                aria-label="切换加载方式"
                value={infiniteMode ? 'infinite' : 'paged'}
                onChange={(value) => setInfiniteMode(value === 'infinite')}
                options={[
                  { value: 'paged', icon: <FileTextOutlined />, tooltip: '分页模式' },
                  {
                    value: 'infinite',
                    icon: <VerticalAlignBottomOutlined />,
                    tooltip: '虚拟列表',
                  },
                ]}
              />
            </div>
          </div>

          {error ? <ErrorState message={error.message} onRetry={refresh} /> : null}

          {!error && loading ? (
            view === 'feed' ? (
              <div className="notice-feed">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="skeleton-feed skeleton-block" />
                ))}
              </div>
            ) : (
              <div className="notice-grid">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="skeleton-card skeleton-block" />
                ))}
              </div>
            )
          ) : null}

          {!error && !loading && items.length === 0 ? (
            <div className="notice-empty">
              <span className="notice-empty-icon" aria-hidden="true">
                <InboxOutlined />
              </span>
              <p className="notice-empty-title">
                {filtered ? '没有找到匹配的公告' : '暂无公告'}
              </p>
              <p className="notice-empty-desc">
                {filtered ? '试试调整筛选条件，或清空后重新浏览全部公告。' : '稍后再来看看。'}
              </p>
              {hasFilters ? (
                <Button type="primary" className="notice-empty-action" onClick={reset}>
                  清空筛选
                </Button>
              ) : null}
            </div>
          ) : null}

          {!error && !loading && items.length > 0 ? renderItems() : null}

          {!error && !loading && !infiniteMode ? (
            <PaginationBar
              page={query.page}
              pageSize={query.pageSize}
              total={total}
              onChange={(page) => {
                apply({ page })
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          ) : null}
        </section>
      </div>
    </div>
  )
}
