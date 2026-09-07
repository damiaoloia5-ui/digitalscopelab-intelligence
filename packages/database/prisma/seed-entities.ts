/**
 * M4 Knowledge Graph 种子（幂等 upsert）：优先公司 + 核心技术实体 + 基础关系。
 * normalizedName 为消歧键（与 AI 实体抽取 upsert 对齐——AI 命中同名实体
 * 即自动挂接到知识网络）。运行：DATABASE_URL=... pnpm db:seed:entities
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

interface SeedEntity {
  type: 'COMPANY' | 'TECH' | 'PRODUCT' | 'LAB'
  name: string
  description: string
  aliases?: string[]
}

const entities: SeedEntity[] = [
  {
    type: 'COMPANY',
    name: 'OpenAI',
    description: 'AI 研究与部署公司，GPT 系列模型与 ChatGPT 的开发者。',
    aliases: ['openai labs'],
  },
  { type: 'COMPANY', name: 'Anthropic', description: 'AI 安全公司，Claude 系列模型开发者。' },
  {
    type: 'COMPANY',
    name: 'Google',
    description: '搜索与 AI 巨头，Gemini、DeepMind 与 TensorFlow 生态。',
    aliases: ['google llc'],
  },
  {
    type: 'COMPANY',
    name: 'Microsoft',
    description: '软件与云巨头，Azure、Copilot 与 OpenAI 深度合作方。',
    aliases: ['msft'],
  },
  {
    type: 'COMPANY',
    name: 'NVIDIA',
    description: 'GPU 与 AI 算力核心供应商，CUDA 生态所有者。',
    aliases: ['nvidia corporation', '黄仁勋公司'],
  },
  { type: 'COMPANY', name: 'Apple', description: '消费电子与软硬一体生态公司，自研芯片路线。' },
  { type: 'COMPANY', name: 'Tesla', description: '电动车与自动驾驶公司，FSD 与 Dojo 超算。' },
  {
    type: 'TECH',
    name: 'Transformer',
    description: '基于自注意力的神经网络架构，现代大模型的基础。',
  },
  {
    type: 'TECH',
    name: 'LLM',
    description: '大规模语言模型（Large Language Model）。',
    aliases: ['large language model'],
  },
  { type: 'TECH', name: 'GPT', description: 'Generative Pre-trained Transformer 模型系列。' },
  { type: 'TECH', name: 'CUDA', description: 'NVIDIA 的并行计算平台与编程模型。' },
  { type: 'TECH', name: 'RAG', description: '检索增强生成（Retrieval-Augmented Generation）。' },
  {
    type: 'TECH',
    name: 'AI Agent',
    description: '具备规划与工具使用能力的智能体系统。',
    aliases: ['agent'],
  },
  { type: 'TECH', name: 'Diffusion Model', description: '扩散生成模型，图像与视频生成主流路线。' },
  { type: 'TECH', name: 'RLHF', description: '基于人类反馈的强化学习对齐方法。' },
  { type: 'PRODUCT', name: 'ChatGPT', description: 'OpenAI 的对话式 AI 产品。' },
  { type: 'PRODUCT', name: 'Claude', description: 'Anthropic 的对话式 AI 产品。' },
  { type: 'PRODUCT', name: 'Gemini', description: 'Google 的多模态模型系列。' },
  { type: 'LAB', name: 'DeepMind', description: 'Google 旗下前沿 AI 研究机构。' },
]

interface SeedRelation {
  from: string
  to: string
  kind: 'develops' | 'uses' | 'competes' | 'based_on' | 'related_to'
}

const relations: SeedRelation[] = [
  { from: 'OpenAI', to: 'GPT', kind: 'develops' },
  { from: 'OpenAI', to: 'ChatGPT', kind: 'develops' },
  { from: 'OpenAI', to: 'RLHF', kind: 'uses' },
  { from: 'Anthropic', to: 'Claude', kind: 'develops' },
  { from: 'Anthropic', to: 'RLHF', kind: 'uses' },
  { from: 'Google', to: 'Gemini', kind: 'develops' },
  { from: 'Google', to: 'DeepMind', kind: 'related_to' },
  { from: 'GPT', to: 'Transformer', kind: 'based_on' },
  { from: 'Claude', to: 'Transformer', kind: 'based_on' },
  { from: 'Gemini', to: 'Transformer', kind: 'based_on' },
  { from: 'LLM', to: 'Transformer', kind: 'based_on' },
  { from: 'LLM', to: 'GPT', kind: 'related_to' },
  { from: 'LLM', to: 'AI Agent', kind: 'related_to' },
  { from: 'AI Agent', to: 'LLM', kind: 'uses' },
  { from: 'RAG', to: 'LLM', kind: 'uses' },
  { from: 'NVIDIA', to: 'CUDA', kind: 'develops' },
  { from: 'OpenAI', to: 'NVIDIA', kind: 'uses' },
  { from: 'Anthropic', to: 'NVIDIA', kind: 'uses' },
  { from: 'OpenAI', to: 'Anthropic', kind: 'competes' },
  { from: 'Google', to: 'OpenAI', kind: 'competes' },
  { from: 'Microsoft', to: 'OpenAI', kind: 'related_to' },
  { from: 'Microsoft', to: 'Anthropic', kind: 'related_to' },
  { from: 'ChatGPT', to: 'Claude', kind: 'competes' },
  { from: 'Diffusion Model', to: 'Transformer', kind: 'related_to' },
]

function normalize(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}

async function main(): Promise<void> {
  const idBySlug = new Map<string, number>()

  for (const entity of entities) {
    const normalizedName = normalize(entity.name)
    const row = await prisma.entity.upsert({
      where: { normalizedName },
      update: { type: entity.type, description: entity.description, aliases: entity.aliases ?? [] },
      create: {
        type: entity.type,
        name: entity.name,
        normalizedName,
        description: entity.description,
        aliases: entity.aliases ?? [],
      },
    })
    idBySlug.set(normalizedName, row.id)
  }

  for (const relation of relations) {
    const fromId = idBySlug.get(normalize(relation.from))
    const toId = idBySlug.get(normalize(relation.to))
    if (!fromId || !toId)
      throw new Error(`seed: missing entity for relation ${relation.from}->${relation.to}`)
    await prisma.entityRelation.upsert({
      where: {
        fromEntityId_toEntityId_kind: {
          fromEntityId: fromId,
          toEntityId: toId,
          kind: relation.kind,
        },
      },
      update: {},
      create: {
        fromEntityId: fromId,
        toEntityId: toId,
        kind: relation.kind,
        source: 'SEED',
        confidence: 1,
      },
    })
  }

  console.log(`seed entities ok: ${entities.length} entities, ${relations.length} relations`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
