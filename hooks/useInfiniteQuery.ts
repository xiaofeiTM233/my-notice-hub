// hooks/useInfiniteQuery.ts
'use client'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, apiFetch } from '@/lib/client/api'
import type { Paginated } from '@/lib/shared/contracts/common'

interface InfiniteState<T> {
  key: string
  items: T[]
  total: number
  page: number
  error: ApiError | null
  moreError: ApiError | null
  loadingMore: boolean
  exhausted: boolean
}

export interface InfiniteQueryResult<T> {
  items: T[]
  total: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: ApiError | null
  moreError: ApiError | null
  loadMore: () => void
  refresh: () => void
}

const EMPTY_STATE: InfiniteState<never> = {
  key: '',
  items: [],
  total: 0,
  page: 0,
  error: null,
  moreError: null,
  loadingMore: false,
  exhausted: false,
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'INTERNAL', '请求失败')
}

// 无限滚动按页累加数据，筛选条件变化时自动回到第一页重新拉取。
export function useInfiniteQuery<T>(
  path: string | null,
  query: Record<string, unknown> | undefined,
  pageSize: number,
  itemKey?: (item: T) => string,
): InfiniteQueryResult<T> {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<InfiniteState<T>>(EMPTY_STATE)

  const queryKey = JSON.stringify(query ?? {})
  const requestKey = path ? `${path}|${queryKey}|${pageSize}` : null

  useEffect(() => {
    if (!path || !requestKey) return

    const controller = new AbortController()
    const params = JSON.parse(queryKey) as Record<string, unknown>

    apiFetch<Paginated<T>>(path, {
      query: { ...params, page: 1, pageSize },
      signal: controller.signal,
    })
      .then((value) => {
        if (controller.signal.aborted) return
        setState({
          key: requestKey,
          items: value.items,
          total: value.total,
          page: value.page,
          error: null,
          moreError: null,
          loadingMore: false,
          exhausted: false,
        })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          key: requestKey,
          items: [],
          total: 0,
          page: 0,
          error: toApiError(error),
          moreError: null,
          loadingMore: false,
          exhausted: false,
        })
      })

    return () => controller.abort()
  }, [path, requestKey, queryKey, pageSize, tick])

  const loadMore = useCallback(() => {
    if (!path || !requestKey) return
    if (state.key !== requestKey) return
    if (state.loadingMore || state.exhausted) return
    if (state.items.length >= state.total) return

    const keyAtRequest = requestKey
    const nextPage = state.page + 1
    const params = JSON.parse(queryKey) as Record<string, unknown>

    setState((prev) =>
      prev.key === keyAtRequest ? { ...prev, loadingMore: true, moreError: null } : prev,
    )

    apiFetch<Paginated<T>>(path, { query: { ...params, page: nextPage, pageSize } })
      .then((value) => {
        setState((prev) => {
          if (prev.key !== keyAtRequest) return prev
          const seen = itemKey ? new Set(prev.items.map(itemKey)) : null
          const appended = seen
            ? value.items.filter((item) => !seen.has(itemKey!(item)))
            : value.items
          return {
            ...prev,
            items: appended.length > 0 ? [...prev.items, ...appended] : prev.items,
            total: value.total,
            page: value.page,
            moreError: null,
            loadingMore: false,
            exhausted: value.items.length === 0,
          }
        })
      })
      .catch((error: unknown) => {
        setState((prev) => {
          if (prev.key !== keyAtRequest) return prev
          return { ...prev, moreError: toApiError(error), loadingMore: false }
        })
      })
  }, [path, requestKey, queryKey, pageSize, state, itemKey])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  const sameKey = requestKey !== null && state.key === requestKey

  return {
    items: sameKey ? state.items : [],
    total: sameKey ? state.total : 0,
    loading: requestKey !== null && !sameKey,
    loadingMore: sameKey && state.loadingMore,
    hasMore: sameKey && !state.exhausted && state.items.length < state.total,
    error: sameKey ? state.error : null,
    moreError: sameKey ? state.moreError : null,
    loadMore,
    refresh,
  }
}
