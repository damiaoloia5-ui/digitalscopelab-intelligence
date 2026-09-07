import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'
import { searchArticles } from './search'

export interface RelatedSignal {
  id: number
  title: string
  url: string
  summaryShort: string | null
  publishedAt: string
  score: number
}

export interface RelatedEntity {
  id: number
  name: string
  type: string
}

export interface RelatedResponse {
  query: string
  signals: RelatedSignal[]
  entities: RelatedEntity[]
}

/**
 * Blog 关联契约（M5）：按关键词返回相关情报信号 + 实体。
 * Blog 侧调用方式见 docs/ECOSYSTEM_INTEGRATION.md（GET，公开，可缓存）。
 */
export async function relatedIntelligence(
  query: string,
  siteUrl: string,
  limit = 5,
): Promise<RelatedResponse> {
  const prisma: PrismaClient = getPrisma()
  const [articles, entities] = await Promise.all([
    searchArticles(query, 1),
    prisma.entity.findMany({
      where: { name: { contains: query } },
      select: { id: true, name: true, type: true },
      take: 5,
    }),
  ])
  return {
    query,
    signals: articles.articles.slice(0, limit).map((hit) => ({
      id: hit.id,
      title: hit.title,
      url: `${siteUrl}/signals/${hit.id}`,
      summaryShort: hit.summaryShort,
      publishedAt: hit.publishedAt.toISOString(),
      score: Number(hit.score.toFixed(3)),
    })),
    entities: entities.map((entity) => ({ id: entity.id, name: entity.name, type: entity.type })),
  }
}

/**
 * Diagram 关联契约（M5）：导出实体图谱为 Diagram 可导入的
 * nodes/edges JSON（技术架构图 / 产业链图数据源）。
 */
export async function exportGraph(limit = 100) {
  const prisma: PrismaClient = getPrisma()
  const relations = await prisma.entityRelation.findMany({
    include: {
      fromEntity: { select: { id: true, name: true, type: true } },
      toEntity: { select: { id: true, name: true, type: true } },
    },
    orderBy: { id: 'asc' },
    take: limit,
  })
  const nodes = new Map<number, { id: number; name: string; type: string }>()
  for (const relation of relations) {
    nodes.set(relation.fromEntity.id, relation.fromEntity)
    nodes.set(relation.toEntity.id, relation.toEntity)
  }
  return {
    format: 'dsl-intelligence/graph-export@1',
    nodes: [...nodes.values()],
    edges: relations.map((relation) => ({
      from: relation.fromEntity.id,
      to: relation.toEntity.id,
      kind: relation.kind,
    })),
  }
}

export interface DevPromptInput {
  title: string
  url: string
  sourceName: string
  tags: string[]
  entities: string[]
}

/**
 * DevPrompt 关联（M5）：由真实信号数据模板化生成开发提示词。
 * 确定性模板（非 AI 调用），输出标注生成规则——诚实可溯源。
 */
export function buildDevPrompt(input: DevPromptInput, locale: 'zh' | 'en' = 'zh'): string {
  const context = [
    `- 标题：${input.title}`,
    `- 来源：${input.sourceName}`,
    `- 原文：${input.url}`,
    input.tags.length > 0 ? `- 标签：${input.tags.join(', ')}` : null,
    input.entities.length > 0 ? `- 实体：${input.entities.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  if (locale === 'en') {
    return [
      '# Dev Prompt (generated from DigitalScope Intelligence signal)',
      'Context:',
      context,
      '',
      'Task: Based on the signal above, outline how a developer could practically',
      'explore or apply this development (e.g. a prototype, migration note, or',
      'evaluation checklist). Cite the original source when referencing facts.',
      '',
      '> Template-generated from signal metadata by DigitalScope Intelligence (not AI-written).',
    ].join('\n')
  }

  return [
    '# 开发提示词（由 DigitalScope Intelligence 信号生成）',
    '背景：',
    context,
    '',
    '任务：基于上述信号，给出开发者可以如何实践或验证该进展的路径',
    '（例如：原型思路、迁移注意事项、评估清单）。引用事实时注明原文来源。',
    '',
    '> 由信号元数据模板化生成（DigitalScope Intelligence，非 AI 撰写）。',
  ].join('\n')
}
