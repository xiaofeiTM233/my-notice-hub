// lib/shared/contracts/media.ts
import { z } from 'zod'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, MEDIA_TYPES } from '@/lib/shared/constants'

export const mediaTypeSchema = z.enum(MEDIA_TYPES)

export const MEDIA_SORT_FIELDS = ['id', 'name', 'author', 'type', 'format'] as const
export type MediaSortField = (typeof MEDIA_SORT_FIELDS)[number]

export const mediaQuerySchema = z.object({
  q: z.string().trim().max(80).default(''),
  type: z.array(mediaTypeSchema).optional(),
  format: z.array(z.string().trim().max(10)).optional(),
  sort: z.enum(MEDIA_SORT_FIELDS).optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE * 2),
})

export const mediaUpdateSchema = z.object({
  name: z.string().trim().max(120).optional(),
  src: z
    .string()
    .trim()
    .max(3_000_000, { message: '源地址过长' })
    .refine((value) => /^(https?:\/\/|data:|\/)/i.test(value), {
      message: '源地址需为 http(s)、data: 或 / 开头的路径',
    })
    .optional(),
  format: z.string().trim().max(10).optional(),
  author: z
    .object({
      name: z.string().trim().max(60).optional(),
      avatar: z.string().trim().optional(),
    })
    .optional(),
})

// 媒体源可为外链、data: 内联或站内绝对路径，与参考实现的表单校验一致
export const mediaLinkCreateSchema = z.object({
  type: mediaTypeSchema,
  src: z
    .string()
    .trim()
    .min(1, { message: '请输入源地址' })
    .max(3_000_000, { message: '源地址过长' })
    .refine((value) => /^(https?:\/\/|data:|\/)/i.test(value), {
      message: '源地址需为 http(s)、data: 或 / 开头的路径',
    }),
  name: z.string().trim().max(120).optional(),
  format: z.string().trim().max(10).optional(),
  author: z
    .object({
      name: z.string().trim().max(60).optional(),
      avatar: z.string().trim().optional(),
    })
    .optional(),
})

export const mediaDtoSchema = z.object({
  id: z.string(),
  type: mediaTypeSchema,
  format: z.string(),
  name: z.string(),
  author: z
    .object({
      name: z.string().optional(),
      avatar: z.string().optional(),
    })
    .nullable(),
  url: z.string(),
  // 仅 url 类型返回原始外链地址，其余类型仍不下发适配器内部标识。
  src: z.string().optional(),
  size: z.number().optional(),
})

export type MediaUpdateInput = z.infer<typeof mediaUpdateSchema>
export type MediaQueryInput = z.infer<typeof mediaQuerySchema>

function positiveInt(value: string | null, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function parseMediaQuery(params: URLSearchParams): MediaQueryInput {
  // 筛选参数支持重复出现，空数组回退为不筛选
  const types = params.getAll('type').filter(Boolean)
  const formats = params.getAll('format').filter(Boolean)
  return mediaQuerySchema.parse({
    q: (params.get('q') ?? '').trim(),
    type: types.length > 0 ? types : undefined,
    format: formats.length > 0 ? formats : undefined,
    sort: params.get('sort') ?? undefined,
    order: params.get('order') ?? undefined,
    page: positiveInt(params.get('page'), 1),
    pageSize: positiveInt(params.get('pageSize'), DEFAULT_PAGE_SIZE * 2),
  })
}
