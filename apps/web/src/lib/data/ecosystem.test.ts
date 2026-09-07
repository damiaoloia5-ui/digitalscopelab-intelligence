import { describe, expect, it } from 'vitest'
import { buildDevPrompt } from './ecosystem'

describe('buildDevPrompt（模板化开发提示词，生态关联 M5）', () => {
  it('包含信号元数据与诚实标注（非 AI 撰写）', () => {
    const prompt = buildDevPrompt(
      {
        title: 'New model release',
        url: 'https://example.com/a',
        sourceName: 'Example',
        tags: ['llm', 'release'],
        entities: ['OpenAI', 'GPT'],
      },
      'zh',
    )
    expect(prompt).toContain('New model release')
    expect(prompt).toContain('OpenAI, GPT')
    expect(prompt).toContain('llm, release')
    expect(prompt).toContain('非 AI 撰写')
  })

  it('英文模板同样包含元数据', () => {
    const prompt = buildDevPrompt(
      { title: 'T', url: 'https://x.example/1', sourceName: 'S', tags: [], entities: [] },
      'en',
    )
    expect(prompt).toContain('not AI-written')
    expect(prompt).toContain('https://x.example/1')
  })
})
