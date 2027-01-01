// lib/server/import/run.ts
import 'server-only'
import dbConnect from '@/lib/db'
import { badRequest, conflict } from '@/lib/server/errors'
import { Setting, type SettingAutoImportSource } from '@/lib/server/models/setting'
import { Notice } from '@/lib/server/models/notice'
import { clearSettingCache, getSetting } from '@/lib/server/setting-store'
import { clampImportLimit, resolveAutoImportSources, resolveSourceConfig } from './config'
import { commitPayload } from './commit'
import { importAdapters, type ImportAdapter } from './registry'

// 锁只防并发，不记录历史；进程异常时最多阻塞这么久
const RUN_LOCK_MS = 5 * 60 * 1000

export interface ImportRunAdapterReport {
  adapter: string
  label: string
  inserted: number
  updated: number
  skipped: number
  failed: number
  error?: string
}

export interface ImportRunReport {
  // false 表示自动导入未启用，本次没有执行
  ran: boolean
  adapters: ImportRunAdapterReport[]
}

export interface RunAutoImportOptions {
  // force 为 true 时忽略全局 enabled 开关，便于手动验证
  force?: boolean
  // 指定单个远程来源时只执行该来源，可临时覆盖配置
  adapterId?: string
  overrides?: Partial<Pick<SettingAutoImportSource, 'limit' | 'skipExisting' | 'duplicate'>>
  trigger?: 'cron' | 'manual'
}

async function acquireLock(): Promise<boolean> {
  await dbConnect()
  const result = await Setting.updateOne(
    { _id: 'singleton', 'autoImport.lockAt': { $not: { $gt: Date.now() - RUN_LOCK_MS } } },
    { $set: { 'autoImport.lockAt': Date.now() } },
  )
  clearSettingCache()
  return result.matchedCount > 0
}

async function releaseLock(): Promise<void> {
  await Setting.updateOne({ _id: 'singleton' }, { $unset: { 'autoImport.lockAt': '' } })
  clearSettingCache()
}

// 远程适配器约定 extra.source 等于适配器 id，据此找出已入库的来源标识
async function loadExistingCids(adapterId: string): Promise<string[]> {
  await dbConnect()
  const docs = await Notice.find(
    { 'extra.source': adapterId, 'extra.cid': { $exists: true, $ne: '' } },
    { 'extra.cid': 1 },
  ).lean<{ extra?: { cid?: string } }[]>()
  const cids: string[] = []
  for (const doc of docs) {
    const cid = doc.extra?.cid
    if (cid) cids.push(cid)
  }
  return cids
}

export async function recordImportLastRun(
  trigger: 'cron' | 'manual',
  report: { inserted: number; updated: number; skipped: number; failed: number },
): Promise<void> {
  await dbConnect()
  await Setting.updateOne(
    { _id: 'singleton' },
    {
      $set: {
        'autoImport.lastRun': {
          at: Math.floor(Date.now() / 1000),
          trigger,
          inserted: report.inserted,
          updated: report.updated,
          skipped: report.skipped,
          failed: report.failed,
        },
      },
    },
  )
  clearSettingCache()
}

function mergeSourceOverrides(
  base: SettingAutoImportSource,
  overrides?: RunAutoImportOptions['overrides'],
): SettingAutoImportSource {
  if (!overrides) return base
  return {
    ...base,
    ...(overrides.limit !== undefined ? { limit: clampImportLimit(overrides.limit) } : {}),
    ...(overrides.skipExisting !== undefined ? { skipExisting: overrides.skipExisting } : {}),
    ...(overrides.duplicate !== undefined ? { duplicate: overrides.duplicate } : {}),
  }
}

// 执行一次导入，定时路由与后台手动运行共用
export async function runAutoImport(options?: RunAutoImportOptions): Promise<ImportRunReport> {
  const setting = await getSetting()
  const config = setting.autoImport
  const trigger = options?.trigger ?? 'cron'

  let selected: { adapter: ImportAdapter; source: SettingAutoImportSource }[] = []
  if (options?.adapterId) {
    const adapter = importAdapters.find((item) => item.id === options.adapterId)
    if (!adapter) throw badRequest('未找到导入来源')
    if (!adapter.remote) throw badRequest('该来源需要上传文件')
    const base = resolveSourceConfig(config, adapter.id)
    selected = [{ adapter, source: mergeSourceOverrides(base, options.overrides) }]
  } else {
    if (!config?.enabled && !options?.force) {
      return { ran: false, adapters: [] }
    }
    const sources = resolveAutoImportSources(config)
    selected = importAdapters
      .filter((adapter) => adapter.remote && sources[adapter.id]?.enabled)
      .map((adapter) => ({ adapter, source: sources[adapter.id] }))
    if (selected.length === 0) throw badRequest('尚未在设置中启用任何导入来源')
  }

  if (!(await acquireLock())) throw conflict('已有导入任务在运行，请稍后重试')

  const reports: ImportRunAdapterReport[] = []
  try {
    for (const { adapter, source } of selected) {
      try {
        const skipCids = source.skipExisting ? await loadExistingCids(adapter.id) : []
        const parsed = await adapter.parse(undefined, { limit: source.limit, skipCids })
        // 部分适配器不处理 options.limit，统一在这里截断到单次上限
        const payload = parsed.slice(0, source.limit)
        const report = await commitPayload({
          adapterId: adapter.id,
          payload,
          duplicate: source.duplicate,
        })
        reports.push({ adapter: adapter.id, label: adapter.label, ...report })
      } catch (error) {
        reports.push({
          adapter: adapter.id,
          label: adapter.label,
          inserted: 0,
          updated: 0,
          skipped: 0,
          failed: 0,
          error: error instanceof Error ? error.message : '导入失败',
        })
      }
    }
  } finally {
    try {
      await releaseLock()
    } catch {
      // 释放失败时由 TTL 兜底，不能覆盖本次导入结果
    }
  }

  const totals = reports.reduce(
    (sum, item) => ({
      inserted: sum.inserted + item.inserted,
      updated: sum.updated + item.updated,
      skipped: sum.skipped + item.skipped,
      failed: sum.failed + item.failed,
    }),
    { inserted: 0, updated: 0, skipped: 0, failed: 0 },
  )
  await recordImportLastRun(trigger, totals)

  return { ran: true, adapters: reports }
}
