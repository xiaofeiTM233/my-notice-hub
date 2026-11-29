// app/api/site-config/route.ts
import { withApi } from '@/lib/server/respond'
import { getSettingOrNull } from '@/lib/server/setting-store'
import { resolveMediaProxyConfig } from '@/lib/shared/media-proxy'
import type { SiteConfigDto } from '@/lib/shared/types'

// 图片模式由反代开关推导，前端据此在 next/image 与 Cloudflare Worker 之间二选一。
export const GET = withApi(
  async (): Promise<SiteConfigDto> => {
    const setting = await getSettingOrNull()
    const proxy = resolveMediaProxyConfig(setting?.media.proxy)
    return { imageMode: proxy.enabled ? 'cacher' : 'next' }
  },
  { cacheControl: 'public, max-age=60, s-maxage=60, stale-while-revalidate=300' },
)
