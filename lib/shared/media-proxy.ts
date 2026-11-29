// lib/shared/media-proxy.ts
import { MEDIA_PROXY_DEFAULT_PREFIX } from './constants'

export interface MediaProxyConfig {
  enabled: boolean
  baseUrl: string
  pathPrefix: string
}

export const DEFAULT_MEDIA_PROXY: MediaProxyConfig = {
  enabled: false,
  baseUrl: '',
  pathPrefix: MEDIA_PROXY_DEFAULT_PREFIX,
}

export function normalizeProxyBaseUrl(value?: string | null): string {
  return (value ?? '').trim().replace(/\/+$/, '')
}

export function normalizeProxyPathPrefix(value?: string | null): string {
  const trimmed = (value ?? '').trim().replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : MEDIA_PROXY_DEFAULT_PREFIX
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

// 老库文档可能缺少 proxy 字段，读取时统一补齐默认值。
export function resolveMediaProxyConfig(
  value?: Partial<MediaProxyConfig> | null,
): MediaProxyConfig {
  return {
    enabled: Boolean(value?.enabled),
    baseUrl: normalizeProxyBaseUrl(value?.baseUrl),
    pathPrefix: normalizeProxyPathPrefix(value?.pathPrefix),
  }
}

// Worker 按「前缀 + 原始地址」解析目标，这里不能对完整地址做 URL 编码。
export function buildMediaProxyUrl(
  config: MediaProxyConfig | undefined | null,
  src: string,
): string | null {
  const resolved = resolveMediaProxyConfig(config)
  if (!resolved.enabled || !resolved.baseUrl) return null
  if (!isHttpUrl(resolved.baseUrl) || !isHttpUrl(src)) return null

  // 外层 URL 交给 WHATWG 解析器，顺带编码空格和非 ASCII 地址，避免非法响应头。
  try {
    return new URL(`${resolved.baseUrl}${resolved.pathPrefix}${src}`).href
  } catch {
    return null
  }
}