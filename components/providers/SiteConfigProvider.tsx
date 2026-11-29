// components/providers/SiteConfigProvider.tsx
'use client'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { SiteConfigDto, SiteImageMode } from '@/lib/shared/types'

const DEFAULT_CONFIG: SiteConfigDto = { imageMode: 'next' }

let cachedConfig: SiteConfigDto | null = null
let pendingConfig: Promise<SiteConfigDto | null> | null = null

interface SiteConfigContextValue {
  imageMode: SiteImageMode
  refresh: () => void
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  imageMode: DEFAULT_CONFIG.imageMode,
  refresh: () => undefined,
})

async function loadSiteConfig(refresh: boolean): Promise<SiteConfigDto | null> {
  if (!refresh) {
    if (cachedConfig) return cachedConfig
    if (pendingConfig) return pendingConfig
  }

  const task = (async () => {
    try {
      const url = refresh ? `/api/site-config?t=${Date.now()}` : '/api/site-config'
      const response = await fetch(url, refresh ? { cache: 'no-store' } : undefined)
      if (!response.ok) return null
      const payload = (await response.json()) as { data?: SiteConfigDto }
      if (!payload.data) return null
      cachedConfig = payload.data
      return cachedConfig
    } catch {
      // 配置读取失败时保持默认的 next/image 优化，图片仍可正常显示。
      return null
    }
  })()

  if (!refresh) pendingConfig = task
  try {
    return await task
  } finally {
    if (!refresh) pendingConfig = null
  }
}

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfigDto>(cachedConfig ?? DEFAULT_CONFIG)

  const refresh = useCallback(() => {
    void loadSiteConfig(true).then((next) => {
      if (next) setConfig(next)
    })
  }, [])

  useEffect(() => {
    void loadSiteConfig(false).then((next) => {
      if (next) setConfig(next)
    })
  }, [])

  const value = useMemo(
    () => ({ imageMode: config.imageMode, refresh }),
    [config.imageMode, refresh],
  )

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>
}

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext)
}
