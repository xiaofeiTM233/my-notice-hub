// lib/server/import/config.ts
import 'server-only'
import { AUTO_IMPORT_DEFAULT_LIMIT, AUTO_IMPORT_MAX_LIMIT } from '@/lib/shared/constants'
import type { SettingAutoImport, SettingAutoImportSource } from '@/lib/server/models/setting'
import { importAdapters } from './registry'

export function clampImportLimit(value?: number): number {
  const limit = value ?? AUTO_IMPORT_DEFAULT_LIMIT
  return Math.min(Math.max(Math.trunc(limit) || AUTO_IMPORT_DEFAULT_LIMIT, 1), AUTO_IMPORT_MAX_LIMIT)
}

// 新配置按来源独立存储；旧文档只有全局 adapters/limit/duplicate，读取时回落兼容
export function resolveSourceConfig(
  value: SettingAutoImport | undefined,
  adapterId: string,
): SettingAutoImportSource {
  const saved = value?.sources?.[adapterId]
  const legacyEnabled = value?.adapters?.includes(adapterId) ?? false
  return {
    enabled: saved?.enabled ?? legacyEnabled,
    limit: clampImportLimit(saved?.limit ?? value?.limit),
    skipExisting: saved?.skipExisting ?? true,
    duplicate: saved?.duplicate ?? value?.duplicate ?? 'skip',
  }
}

export function resolveAutoImportSources(
  value: SettingAutoImport | undefined,
): Record<string, SettingAutoImportSource> {
  const result: Record<string, SettingAutoImportSource> = {}
  for (const adapter of importAdapters) {
    if (!adapter.remote) continue
    result[adapter.id] = resolveSourceConfig(value, adapter.id)
  }
  return result
}
