// app/api/admin/settings/route.ts
import type { NextRequest } from 'next/server'
import { withApi } from '@/lib/server/respond'
import { readJson } from '@/lib/server/params'
import { requireAdmin } from '@/lib/server/guard'
import { clearChannelAccessCache } from '@/lib/server/access'
import { badRequest } from '@/lib/server/errors'
import { settingsPatchSchema } from '@/lib/shared/contracts/settings'
import { importAdapters } from '@/lib/server/import/registry'
import { STORAGE_CREDENTIAL_KEYS } from '@/lib/shared/constants'
import {
  isHttpUrl,
  normalizeProxyBaseUrl,
  normalizeProxyPathPrefix,
} from '@/lib/shared/media-proxy'
import { Setting, type SettingAutoImportSource } from '@/lib/server/models/setting'
import { clearSettingCache, getSetting } from '@/lib/server/setting-store'
import { toSettingDto } from '@/lib/server/dto'
import dbConnect from '@/lib/db'

export const GET = withApi(async () => {
  await requireAdmin()
  return toSettingDto(await getSetting())
})

export const PATCH = withApi(async (request: NextRequest) => {
  await requireAdmin()
  const patch = settingsPatchSchema.parse(await readJson(request))

  const set: Record<string, unknown> = {}
  const unset: Record<string, unknown> = {}

  if (patch.admin?.username !== undefined) set['admin.username'] = patch.admin.username
  if (patch.media?.type !== undefined) set['media.type'] = patch.media.type
  if (patch.media?.maxUploadSize !== undefined) set['media.maxUploadSize'] = patch.media.maxUploadSize
  if (patch.media?.allowedFormats !== undefined) {
    set['media.allowedFormats'] = patch.media.allowedFormats.map((format) => format.toLowerCase())
  }

  if (patch.media?.proxy) {
    const current = await getSetting()
    const nextEnabled = patch.media.proxy.enabled ?? current.media.proxy?.enabled ?? false
    const nextBaseUrl =
      patch.media.proxy.baseUrl !== undefined
        ? normalizeProxyBaseUrl(patch.media.proxy.baseUrl)
        : normalizeProxyBaseUrl(current.media.proxy?.baseUrl)
    if (nextBaseUrl && !isHttpUrl(nextBaseUrl)) throw badRequest('反代地址必须是 http(s) URL')
    if (nextEnabled && !nextBaseUrl) throw badRequest('开启反代前请填写反代地址')

    if (patch.media.proxy.enabled !== undefined) set['media.proxy.enabled'] = patch.media.proxy.enabled
    if (patch.media.proxy.baseUrl !== undefined) set['media.proxy.baseUrl'] = nextBaseUrl
    if (patch.media.proxy.pathPrefix !== undefined) {
      const nextPathPrefix = normalizeProxyPathPrefix(patch.media.proxy.pathPrefix)
      if (!/^\/[A-Za-z0-9._~\-/]*\/$/.test(nextPathPrefix)) throw badRequest('反代路径前缀格式无效')
      set['media.proxy.pathPrefix'] = nextPathPrefix
    }
  }

  for (const [key, value] of Object.entries(patch.media?.credentials ?? {})) {
    if (!(STORAGE_CREDENTIAL_KEYS as readonly string[]).includes(key)) continue
    if (value === null || value === '') {
      unset[`media.${key}`] = ''
      continue
    }
    set[`media.${key}`] = value
  }

  if (patch.autoImport?.enabled !== undefined) set['autoImport.enabled'] = patch.autoImport.enabled
  if (patch.autoImport?.sources !== undefined) {
    const remoteIds = new Set(
      importAdapters.filter((adapter) => adapter.remote).map((adapter) => adapter.id),
    )
    const unknown = patch.autoImport.sources.filter((item) => !remoteIds.has(item.id))
    if (unknown.length > 0) {
      throw badRequest(`不支持自动导入的来源：${unknown.map((item) => item.id).join('、')}`)
    }
    const sources: Record<string, SettingAutoImportSource> = {}
    for (const item of patch.autoImport.sources) {
      sources[item.id] = {
        enabled: item.enabled,
        limit: item.limit,
        skipExisting: item.skipExisting,
        duplicate: item.duplicate,
      }
    }
    set['autoImport.sources'] = sources
    set['autoImport.adapters'] = patch.autoImport.sources
      .filter((item) => item.enabled)
      .map((item) => item.id)
  }
  if (patch.autoImport?.adapters !== undefined) {
    // 只有远程适配器能被定时拉取，写库前先过滤掉未知或非远程的标识
    const remoteIds = new Set(
      importAdapters.filter((adapter) => adapter.remote).map((adapter) => adapter.id),
    )
    const unknown = patch.autoImport.adapters.filter((id) => !remoteIds.has(id))
    if (unknown.length > 0) throw badRequest(`不支持自动导入的来源：${unknown.join('、')}`)
    set['autoImport.adapters'] = [...new Set(patch.autoImport.adapters)]
  }
  if (patch.autoImport?.limit !== undefined) set['autoImport.limit'] = patch.autoImport.limit
  if (patch.autoImport?.duplicate !== undefined) {
    set['autoImport.duplicate'] = patch.autoImport.duplicate
  }

  if (patch.access?.defaultChannelVisibility !== undefined) {
    set['access.defaultChannelVisibility'] = patch.access.defaultChannelVisibility
  }

  if (Object.keys(set).length > 0 || Object.keys(unset).length > 0) {
    await dbConnect()
    await Setting.updateOne(
      { _id: 'singleton' },
      {
        ...(Object.keys(set).length > 0 ? { $set: set } : {}),
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
    )
    clearSettingCache()
    clearChannelAccessCache()
  }

  return toSettingDto(await getSetting())
})
