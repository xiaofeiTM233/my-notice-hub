// lib/server/access.ts
import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { auth } from '@/auth'
import dbConnect from '@/lib/db'
import {
  API_KEY_LAST_USED_INTERVAL_SECONDS,
  API_KEY_PREFIX,
  CHANNEL_ACCESS_CACHE_TTL_MS,
  DEFAULT_CHANNEL_VISIBILITY,
  type ApiKeyChannelMode,
  type ChannelVisibility,
} from '@/lib/shared/constants'
import { forbidden, notFound } from './errors'
import { ApiKey, type IApiKey } from './models/api-key'
import { ChannelPolicy, type IChannelPolicy } from './models/channel-policy'
import { Notice } from './models/notice'
import { getSettingOrNull } from './setting-store'

// 'all' 表示不做频道限制，数组表示只允许其中列出的频道。
export type ChannelScope = 'all' | string[]

export interface AccessPrincipal {
  kind: 'admin' | 'apiKey' | 'anonymous'
  id: string
  name: string
  write: boolean
  channelMode: ApiKeyChannelMode
  channels: string[]
}

const ANONYMOUS: AccessPrincipal = {
  kind: 'anonymous',
  id: '',
  name: 'anonymous',
  write: false,
  channelMode: 'public',
  channels: [],
}

interface ChannelAccessState {
  defaultVisibility: ChannelVisibility
  overrides: Map<string, ChannelVisibility>
}

let accessCache: { value: ChannelAccessState; at: number } | null = null

export function clearChannelAccessCache(): void {
  accessCache = null
}

export async function getChannelAccessState(): Promise<ChannelAccessState> {
  if (accessCache && Date.now() - accessCache.at < CHANNEL_ACCESS_CACHE_TTL_MS) {
    return accessCache.value
  }

  await dbConnect()
  const [setting, policies] = await Promise.all([
    getSettingOrNull(),
    ChannelPolicy.find({}, { channel: 1, visibility: 1 }).lean<
      Pick<IChannelPolicy, 'channel' | 'visibility'>[]
    >(),
  ])

  const value: ChannelAccessState = {
    defaultVisibility:
      setting?.access?.defaultChannelVisibility ?? DEFAULT_CHANNEL_VISIBILITY,
    overrides: new Map(policies.map((policy) => [policy.channel, policy.visibility])),
  }
  accessCache = { value, at: Date.now() }
  return value
}

export function isChannelVisible(state: ChannelAccessState, channel: string): boolean {
  return (state.overrides.get(channel) ?? state.defaultVisibility) === 'public'
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = `${API_KEY_PREFIX}${randomBytes(24).toString('base64url')}`
  // 前缀仅用于后台识别，长度固定且不足以还原密钥。
  const prefix = key.slice(0, API_KEY_PREFIX.length + 6)
  return { key, prefix, hash: hashApiKey(key) }
}

export function extractApiKey(request: Request): string | null {
  const authorization = request.headers.get('authorization')
  if (authorization) {
    const matched = /^Bearer\s+(.+)$/i.exec(authorization.trim())
    if (matched) return matched[1].trim()
  }
  const headerKey = request.headers.get('x-api-key')
  return headerKey?.trim() || null
}

async function getAdminAccess(): Promise<AccessPrincipal | null> {
  const session = await auth().catch(() => null)
  if (!session?.user) return null

  // 与 requireAdmin 保持一致，改密后旧会话立即失效。
  const setting = await getSettingOrNull()
  if (!setting) return null
  if ((session.sv ?? -1) !== setting.admin.sessionVersion) return null

  return {
    kind: 'admin',
    id: 'admin',
    name: session.user.name ?? setting.admin.username,
    write: true,
    channelMode: 'all',
    channels: [],
  }
}

async function getApiKeyAccess(request: Request): Promise<AccessPrincipal | null> {
  const key = extractApiKey(request)
  if (!key || !key.startsWith(API_KEY_PREFIX)) return null

  await dbConnect()
  const doc = await ApiKey.findOne({ hash: hashApiKey(key) }).lean<IApiKey | null>()
  if (!doc || !doc.enabled) return null

  const now = Math.floor(Date.now() / 1000)
  if (doc.expiresAt && doc.expiresAt <= now) return null

  if (!doc.lastUsedAt || now - doc.lastUsedAt >= API_KEY_LAST_USED_INTERVAL_SECONDS) {
    await ApiKey.updateOne({ _id: doc._id }, { $set: { lastUsedAt: now } }).catch(() => {})
  }

  return {
    kind: 'apiKey',
    id: String(doc._id),
    name: doc.name,
    write: doc.permission === 'write',
    channelMode: doc.channelMode,
    channels: doc.channels ?? [],
  }
}

export async function resolveAccess(request: Request): Promise<AccessPrincipal> {
  const admin = await getAdminAccess()
  if (admin) return admin
  const apiKey = await getApiKeyAccess(request)
  return apiKey ?? ANONYMOUS
}

async function listPublicChannels(): Promise<string[]> {
  await dbConnect()
  const [channels, state] = await Promise.all([
    Notice.distinct('meta.channel'),
    getChannelAccessState(),
  ])
  return channels.map(String).filter((channel) => isChannelVisible(state, channel))
}

export async function resolveVisibleChannels(access: AccessPrincipal): Promise<ChannelScope> {
  if (access.channelMode === 'all') return 'all'
  if (access.channelMode === 'custom') return [...new Set(access.channels)]
  return listPublicChannels()
}

export async function canAccessChannel(
  access: AccessPrincipal,
  channel: string,
): Promise<boolean> {
  if (access.channelMode === 'all') return true
  if (access.channelMode === 'custom') return access.channels.includes(channel)
  return isChannelVisible(await getChannelAccessState(), channel)
}

// 写入操作直接拒绝并说明原因，避免调用方误以为数据丢失。
export async function assertChannelAccess(
  access: AccessPrincipal,
  channel: string,
): Promise<void> {
  if (await canAccessChannel(access, channel)) return
  throw forbidden(`API 密钥没有频道「${channel}」的操作权限`)
}

export async function assertNoticeAccess(
  noticeId: string,
  access: AccessPrincipal,
): Promise<void> {
  await dbConnect()
  const doc = await Notice.findById(noticeId, { 'meta.channel': 1 }).lean<
    { meta: { channel: string } } | null
  >()
  if (!doc) throw notFound('文章不存在')
  await assertChannelAccess(access, doc.meta.channel)
}

// 频道可见性只约束文章与统计接口，媒体元信息仍需按引用关系补充屏蔽。
export async function hiddenMediaIds(channels: ChannelScope): Promise<string[]> {
  if (channels === 'all') return []
  await dbConnect()
  const hiddenNotices = await Notice.find(
    { 'meta.channel': { $nin: channels } },
    { 'content.cover': 1, 'content.entities': 1, 'content.author.avatar': 1 },
  ).lean<{ content?: { cover?: string; entities?: string[]; author?: { avatar?: string } } }[]>()

  const ids = new Set<string>()
  const add = (value: string | undefined) => {
    if (value && /^[0-9a-f]{24}$/i.test(value)) ids.add(value)
  }
  for (const notice of hiddenNotices) {
    const content = notice.content
    if (!content) continue
    add(content.cover)
    add(content.author?.avatar)
    if (Array.isArray(content.entities)) {
      for (const entity of content.entities) add(entity)
    }
  }
  return [...ids]
}
