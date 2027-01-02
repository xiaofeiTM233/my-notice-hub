// components/site/FilterPanel.tsx
'use client'
import { CheckOutlined } from '@ant-design/icons'
import { DatePicker } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import {
  MAX_TAGS_PER_NOTICE,
  NOTICE_PRIORITIES,
  PRIORITY_LABEL,
  type NoticePriority,
} from '@/lib/shared/constants'
import type { NoticeQuery } from '@/lib/shared/notice-query'
import type { TagStat } from '@/lib/shared/types'

interface FilterPanelProps {
  query: NoticeQuery
  tags: TagStat[]
  onChange: (patch: Partial<NoticeQuery>) => void
  onReset: () => void
}

function toRange(query: NoticeQuery): [Dayjs | null, Dayjs | null] | null {
  if (!query.from && !query.to) return null
  return [
    query.from ? dayjs(query.from * 1000) : null,
    query.to ? dayjs(query.to * 1000) : null,
  ]
}

export function FilterPanel({ query, tags, onChange, onReset }: FilterPanelProps) {
  const hasFilters =
    query.channel.length > 0 ||
    query.priority.length > 0 ||
    query.tag.length > 0 ||
    query.q.trim().length > 0 ||
    Boolean(query.from) ||
    Boolean(query.to)

  const togglePriority = (priority: NoticePriority) => {
    const next = query.priority.includes(priority)
      ? query.priority.filter((item) => item !== priority)
      : [...query.priority, priority]
    onChange({ priority: next })
  }

  const toggleTag = (tag: string) => {
    const next = query.tag.includes(tag)
      ? query.tag.filter((item) => item !== tag)
      : [...query.tag, tag].slice(-MAX_TAGS_PER_NOTICE)
    onChange({ tag: next })
  }

  return (
    <aside className="filter-rail" aria-label="筛选条件">
      <div className="rail-head">
        <span className="rail-title">筛选</span>
        <button type="button" className="rail-reset" onClick={onReset} disabled={!hasFilters}>
          重置
        </button>
      </div>

      <div className="rail-group">
        <span className="rail-label">发布时间</span>
        <DatePicker.RangePicker
          className="date-range"
          value={toRange(query)}
          size="small"
          allowClear
          placeholder={['开始日期', '结束日期']}
          onChange={(values) =>
            onChange({
              from: values?.[0] ? values[0].startOf('day').unix() : undefined,
              to: values?.[1] ? values[1].endOf('day').unix() : undefined,
            })
          }
        />
      </div>

      <div className="rail-group">
        <span className="rail-label">优先级</span>
        <div className="priority-list">
          {NOTICE_PRIORITIES.map((priority) => {
            const active = query.priority.includes(priority)
            return (
              <button
                key={priority}
                type="button"
                className={`priority-item ${priority}${active ? ' is-active' : ''}`}
                onClick={() => togglePriority(priority)}
                aria-pressed={active}
              >
                <span className="dot" aria-hidden="true" />
                <span>{PRIORITY_LABEL[priority]}</span>
                <CheckOutlined className="check" />
              </button>
            )
          })}
        </div>
      </div>

      {tags.length > 0 ? (
        <div className="rail-group">
          <span className="rail-label">标签</span>
          <div className="tag-list">
            {tags.map((item) => {
              const active = query.tag.includes(item.tag)
              return (
                <button
                  key={item.tag}
                  type="button"
                  className={`tag-chip${active ? ' is-active' : ''}`}
                  onClick={() => toggleTag(item.tag)}
                  aria-pressed={active}
                >
                  {item.tag}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </aside>
  )
}
