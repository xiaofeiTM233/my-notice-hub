// lib/shared/types.ts
import type { MediaType, NoticePriority } from './constants'

export interface NoticeAuthorDto {
  name?: string
  avatar?: string
}

export interface NoticeSummaryDto {
  id: string
  title: string
  summary: string
  channel: string
  priority: NoticePriority
  timestamp: number
  tags: string[]
  cover: string | null
  author: NoticeAuthorDto | null
  entityCount: number
}

export interface NoticeDetailDto extends NoticeSummaryDto {
  body: string
  bodyFormat: 'markdown' | 'html'
  entities: string[]
  extra?: Record<string, unknown>
}

export interface NoticeNeighborDto {
  id: string
  title: string
}

export interface NoticeAttachmentDto {
  id: string
  name: string
  format: string
}

export interface NoticeDetailResponse extends NoticeDetailDto {
  prev: NoticeNeighborDto | null
  next: NoticeNeighborDto | null
  attachments: NoticeAttachmentDto[]
}

export interface MarkdownHeading {
  id: string
  text: string
  level: number
}

export interface RenderedNoticeBody {
  html: string
  headings: MarkdownHeading[]
}

export interface MediaDto {
  id: string
  type: MediaType
  format: string
  name: string
  author: NoticeAuthorDto | null
  url: string
  // 仅 url 类型返回原始外链地址，其余类型不下发适配器内部标识。
  src?: string
  size?: number
}

export interface ChannelStat {
  channel: string
  count: number
}

export interface TagStat {
  tag: string
  count: number
}

export interface StorageFieldState {
  set: boolean
  hint: string
}

export interface AutoImportSettingDto {
  enabled: boolean
  adapters: string[]
  limit: number
  duplicate: 'skip' | 'overwrite'
}

export interface SettingDto {
  admin: {
    username: string
    passwordUpdatedAt: number
  }
  media: {
    type: MediaType
    maxUploadSize: number
    allowedFormats: string[]
    credentials: Record<string, StorageFieldState>
    proxy: {
      enabled: boolean
      baseUrl: string
      pathPrefix: string
    }
  }
  autoImport: AutoImportSettingDto
}

export type SiteImageMode = 'next' | 'cacher'

export interface SiteConfigDto {
  imageMode: SiteImageMode
}

export interface ImportAdapterInfo {
  id: string
  label: string
  accepts: string[]
  remote: boolean
  description?: string
}

export interface ImportInvalidDto {
  index: number
  path: string
  message: string
}

export interface ImportRunAdapterReportDto {
  adapter: string
  label: string
  inserted: number
  skipped: number
  failed: number
  error?: string
}

export interface ImportRunReportDto {
  ran: boolean
  adapters: ImportRunAdapterReportDto[]
}

export interface ImportPreviewDto {
  jobId: string
  adapter: string
  filename: string
  total: number
  validCount: number
  invalidCount: number
  invalid: ImportInvalidDto[]
  sample: unknown[]
}

export interface ImportReportDto {
  inserted: number
  skipped: number
  failed: number
}

export interface StorageTestResultDto {
  ok: boolean
  type: MediaType
  tookMs: number
}

export interface MediaReferenceDto {
  id: string
  title: string
}
