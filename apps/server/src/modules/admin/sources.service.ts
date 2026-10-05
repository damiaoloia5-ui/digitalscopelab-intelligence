import { z } from 'zod'
import { Prisma } from '@prisma/client'
import type { PrismaClient } from '@dsl-intelligence/database'

import { AdminServiceError } from './admin.service'

/**
 * Sources CRUD（V0.14 #4：sources 结束 seed-only——Admin 端管理界面配套服务端）。
 *
 * 语义约定：
 * - RSS 源必须提供 feedUrl（FETCH 只抓 type=RSS 且 feedUrl 非空的源）；
 * - API / MANUAL 源不参与自动抓取（listDueSources 过滤 type=RSS），
 *   feedUrl 仅作登记（API 适配器属后续工程，不虚标能力）；
 * - reliabilityScore：0–100 可靠性评分，进入 importance v2 来源层级缩放；
 * - fetchConfig（W1-C3 频道过滤）：整块替换语义——PATCH 提交即覆盖原 JSON；
 *   skipTitlePatterns 必须可编译为正则（ReDoS 面用条数 ≤32、长度 ≤64 收敛）；
 * - 已有文章的源禁止物理删除（历史归因不可断链），用 isActive=false 停用。
 */

export const SOURCE_TYPES = ['RSS', 'API', 'MANUAL'] as const
export const SOURCE_TIERS = ['T1', 'T2', 'T3'] as const

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'code 须为小写字母/数字/连字符')
const urlSchema = z.string().trim().url().max(768)

const skipTerm = z.string().trim().min(1).max(64)
const skipTitlePattern = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .superRefine((value, ctx) => {
    try {
      // 词面长度已限 64、条数 ≤32——ReDoS 暴露面收敛；编译失败即时拒绝
      new RegExp(value)
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'skipTitlePatterns 含无效正则（SOURCE_FETCHCONFIG_INVALID）',
      })
    }
  })

export const FetchConfigSchema = z
  .object({
    intervalMinutes: z.number().int().min(1).max(1440).optional(),
    maxItems: z.number().int().min(1).max(50).optional(),
    skipCategories: z.array(skipTerm).max(32).optional(),
    skipTitlePatterns: z.array(skipTitlePattern).max(32).optional(),
  })
  .strict()

export const SourceBodySchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2).max(120),
  homeUrl: urlSchema,
  feedUrl: urlSchema.nullish(),
  type: z.enum(SOURCE_TYPES),
  tier: z.enum(SOURCE_TIERS),
  language: z
    .string()
    .trim()
    .regex(/^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/i, 'language 须为 BCP-47 风格（如 en / zh-CN）')
    .max(8),
  defaultCategoryId: z.number().int().positive().nullish(),
  reliabilityScore: z.number().min(0).max(100).nullish(),
  isActive: z.boolean().default(true),
  fetchConfig: FetchConfigSchema.nullish(),
})

export const SourcePatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  homeUrl: urlSchema.optional(),
  feedUrl: urlSchema.nullish(),
  type: z.enum(SOURCE_TYPES).optional(),
  tier: z.enum(SOURCE_TIERS).optional(),
  language: z
    .string()
    .trim()
    .regex(/^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/i, 'language 须为 BCP-47 风格（如 en / zh-CN）')
    .max(8)
    .optional(),
  defaultCategoryId: z.number().int().positive().nullish(),
  reliabilityScore: z.number().min(0).max(100).nullish(),
  isActive: z.boolean().optional(),
  fetchConfig: FetchConfigSchema.nullish(),
})

export type SourceBody = z.infer<typeof SourceBodySchema>
export type SourcePatch = z.infer<typeof SourcePatchSchema>

export class SourceService {
  constructor(private readonly prisma: PrismaClient) {}

  async list() {
    const rows = await this.prisma.source.findMany({
      orderBy: [{ tier: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        homeUrl: true,
        feedUrl: true,
        type: true,
        tier: true,
        language: true,
        defaultCategoryId: true,
        reliabilityScore: true,
        isActive: true,
        fetchConfig: true,
        lastFetchedAt: true,
        lastStatus: true,
        consecutiveFailures: true,
        lastError: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { articles: true } },
      },
    })
    return rows.map(({ _count, ...row }) => ({ ...row, articleCount: _count.articles }))
  }

  async create(input: SourceBody) {
    if (input.type === 'RSS' && (input.feedUrl === null || input.feedUrl === undefined)) {
      throw new AdminServiceError(400, 'SOURCE_FEED_REQUIRED', 'RSS 源必须提供 feedUrl')
    }
    if (input.defaultCategoryId !== null && input.defaultCategoryId !== undefined) {
      await this.assertCategoryExists(input.defaultCategoryId)
    }
    try {
      return await this.prisma.source.create({
        data: {
          code: input.code,
          name: input.name,
          homeUrl: input.homeUrl,
          feedUrl: input.feedUrl ?? null,
          type: input.type,
          tier: input.tier,
          language: input.language.toLowerCase(),
          defaultCategoryId: input.defaultCategoryId ?? null,
          reliabilityScore: input.reliabilityScore ?? null,
          isActive: input.isActive,
          fetchConfig: input.fetchConfig ?? Prisma.JsonNull,
        },
      })
    } catch (err) {
      throw this.mapPrismaError(err, '创建')
    }
  }

  async update(id: number, input: SourcePatch) {
    const existing = await this.prisma.source.findUnique({ where: { id } })
    if (existing === null) throw new AdminServiceError(404, 'SOURCE_NOT_FOUND', '源不存在')
    const effectiveType = input.type ?? existing.type
    if (
      effectiveType === 'RSS' &&
      (input.feedUrl === null || (input.feedUrl === undefined && existing.feedUrl === null))
    ) {
      throw new AdminServiceError(400, 'SOURCE_FEED_REQUIRED', 'RSS 源必须保留 feedUrl')
    }
    if (input.defaultCategoryId !== null && input.defaultCategoryId !== undefined) {
      await this.assertCategoryExists(input.defaultCategoryId)
    }
    const data: Record<string, unknown> = {}
    if (input.name !== undefined) data.name = input.name
    if (input.homeUrl !== undefined) data.homeUrl = input.homeUrl
    if (input.feedUrl !== undefined) data.feedUrl = input.feedUrl ?? null
    if (input.type !== undefined) data.type = input.type
    if (input.tier !== undefined) data.tier = input.tier
    if (input.language !== undefined) data.language = input.language.toLowerCase()
    if (input.defaultCategoryId !== undefined)
      data.defaultCategoryId = input.defaultCategoryId ?? null
    if (input.reliabilityScore !== undefined) data.reliabilityScore = input.reliabilityScore ?? null
    if (input.isActive !== undefined) data.isActive = input.isActive
    // W1-C3：fetchConfig 整块替换（null=清除全部过滤配置）
    if (input.fetchConfig !== undefined) data.fetchConfig = input.fetchConfig ?? Prisma.JsonNull
    try {
      return await this.prisma.source.update({ where: { id }, data })
    } catch (err) {
      throw this.mapPrismaError(err, '更新')
    }
  }

  async remove(id: number) {
    const existing = await this.prisma.source.findUnique({
      where: { id },
      select: { id: true, code: true, _count: { select: { articles: true } } },
    })
    if (existing === null) throw new AdminServiceError(404, 'SOURCE_NOT_FOUND', '源不存在')
    if (existing._count.articles > 0) {
      throw new AdminServiceError(
        409,
        'SOURCE_HAS_ARTICLES',
        `该源已有 ${existing._count.articles} 篇文章，禁止删除（历史归因不可断链）；请改用 isActive=false 停用`,
      )
    }
    await this.prisma.source.delete({ where: { id } })
    return { ok: true }
  }

  private async assertCategoryExists(categoryId: number) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } })
    if (category === null) {
      throw new AdminServiceError(400, 'CATEGORY_NOT_FOUND', `分类 ${categoryId} 不存在`)
    }
  }

  private mapPrismaError(err: unknown, action: string): unknown {
    const code = (err as { code?: string }).code
    if (code === 'P2002') {
      throw new AdminServiceError(409, 'SOURCE_CODE_DUPLICATE', `${action}失败：code 已存在`)
    }
    if (code === 'P2003') {
      throw new AdminServiceError(400, 'SOURCE_FK_INVALID', `${action}失败：外键引用无效`)
    }
    return err
  }
}
