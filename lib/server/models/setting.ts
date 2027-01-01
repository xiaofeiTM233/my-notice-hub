// lib/server/models/setting.ts
import { Schema, model, models, type Model } from 'mongoose'
import {
  AUTO_IMPORT_DEFAULT_LIMIT,
  CHANNEL_VISIBILITIES,
  DEFAULT_CHANNEL_VISIBILITY,
  MEDIA_PROXY_DEFAULT_PREFIX,
  MEDIA_TYPES,
  type ChannelVisibility,
  type MediaType,
} from '@/lib/shared/constants'

export interface SettingAdmin {
  username: string
  passwordHash: string
  passwordSalt: string
  passwordUpdatedAt: number
  sessionVersion: number
}

export interface SettingMediaProxy {
  enabled: boolean
  baseUrl: string
  pathPrefix: string
}

export interface SettingMedia {
  type: MediaType
  maxUploadSize: number
  allowedFormats: string[]
  proxy?: SettingMediaProxy
  vercelToken?: string
  r2AccessKeyId?: string
  r2SecretAccessKey?: string
  r2Endpoint?: string
  r2Bucket?: string
  r2PublicUrl?: string
  webdavUrl?: string
  webdavUser?: string
  webdavPass?: string
  webdavBasePath?: string
  edgeoneToken?: string
  edgeoneProjectId?: string
  edgeoneStoreName?: string
}

export interface SettingAutoImportSource {
  enabled: boolean
  limit: number
  skipExisting: boolean
  duplicate: 'skip' | 'overwrite'
}

export interface SettingAutoImportLastRun {
  at: number
  trigger: 'cron' | 'manual'
  inserted: number
  updated: number
  skipped: number
  failed: number
}

export interface SettingAutoImport {
  enabled: boolean
  // 兼容旧文档：旧版全局配置，新写入以 sources 为准
  adapters?: string[]
  limit?: number
  duplicate?: 'skip' | 'overwrite'
  sources?: Record<string, SettingAutoImportSource>
  lastRun?: SettingAutoImportLastRun
  // 运行锁时间戳，避免定时任务与手动运行并发写入
  lockAt?: number
}

export interface SettingAccess {
  defaultChannelVisibility: ChannelVisibility
}

export interface ISetting {
  _id: string
  admin: SettingAdmin
  media: SettingMedia
  autoImport: SettingAutoImport
  access: SettingAccess
}

const adminSchema = new Schema<SettingAdmin>(
  {
    username: { type: String, required: true, default: 'admin' },
    passwordHash: { type: String, required: true },
    passwordSalt: { type: String, required: true },
    passwordUpdatedAt: { type: Number, required: true, default: 0 },
    sessionVersion: { type: Number, required: true, default: 0 },
  },
  { _id: false },
)

const proxySchema = new Schema<SettingMediaProxy>(
  {
    enabled: { type: Boolean, default: false },
    baseUrl: { type: String, default: '' },
    pathPrefix: { type: String, default: MEDIA_PROXY_DEFAULT_PREFIX },
  },
  { _id: false },
)

const mediaSchema = new Schema<SettingMedia>(
  {
    type: { type: String, enum: MEDIA_TYPES, required: true, default: 'base64' },
    maxUploadSize: { type: Number, required: true, default: 4 * 1024 * 1024 },
    allowedFormats: { type: [String], default: [] },
    proxy: {
      type: proxySchema,
      default: () => ({
        enabled: false,
        baseUrl: '',
        pathPrefix: MEDIA_PROXY_DEFAULT_PREFIX,
      }),
    },
    vercelToken: { type: String },
    r2AccessKeyId: { type: String },
    r2SecretAccessKey: { type: String },
    r2Endpoint: { type: String },
    r2Bucket: { type: String },
    r2PublicUrl: { type: String },
    webdavUrl: { type: String },
    webdavUser: { type: String },
    webdavPass: { type: String },
    webdavBasePath: { type: String },
    edgeoneToken: { type: String },
    edgeoneProjectId: { type: String },
    edgeoneStoreName: { type: String },
  },
  { _id: false },
)

const autoImportSchema = new Schema<SettingAutoImport>(
  {
    enabled: { type: Boolean, required: true, default: false },
    adapters: { type: [String], default: [] },
    limit: { type: Number, required: true, default: AUTO_IMPORT_DEFAULT_LIMIT },
    duplicate: { type: String, enum: ['skip', 'overwrite'], required: true, default: 'skip' },
    sources: { type: Schema.Types.Mixed, default: {} },
    lastRun: {
      at: { type: Number },
      trigger: { type: String, enum: ['cron', 'manual'] },
      inserted: { type: Number },
      updated: { type: Number },
      skipped: { type: Number },
      failed: { type: Number },
    },
    lockAt: { type: Number },
  },
  { _id: false },
)

const accessSchema = new Schema<SettingAccess>(
  {
    defaultChannelVisibility: {
      type: String,
      enum: CHANNEL_VISIBILITIES,
      required: true,
      default: DEFAULT_CHANNEL_VISIBILITY,
    },
  },
  { _id: false },
)

const settingSchema = new Schema<ISetting>(
  {
    _id: { type: String, default: 'singleton' },
    admin: { type: adminSchema, required: true },
    media: { type: mediaSchema, required: true },
    autoImport: { type: autoImportSchema, required: true, default: () => ({}) },
    access: { type: accessSchema, required: true, default: () => ({}) },
  },
  { versionKey: false },
)

export const Setting: Model<ISetting> =
  (models.Setting as Model<ISetting> | undefined) ?? model<ISetting>('Setting', settingSchema)
