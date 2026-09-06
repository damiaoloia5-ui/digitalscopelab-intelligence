/**
 * 词典结构：zh-CN 为 schema 定义方，en-US 以 `: Dictionary` 结构对齐
 * （复刻 blog 仓模式：编译期查缺键 + 运行时键结构测试兜底）。
 */
export const zhCN = {
  site: {
    name: 'DigitalScope Intelligence',
    tagline: '全球科技前沿智能情报平台',
  },
  home: {
    phase: '建设阶段 · M0',
    note: '平台脚手架已就绪；数据、简报与趋势评分将在后续里程碑上线。',
  },
}

export type Dictionary = typeof zhCN

export const enUS: Dictionary = {
  site: {
    name: 'DigitalScope Intelligence',
    tagline: 'Global frontier tech intelligence platform',
  },
  home: {
    phase: 'Build phase · M0',
    note: 'Scaffolding is in place; data, briefs and trend scores land in later milestones.',
  },
}

export const dictionaries: Record<'zh-CN' | 'en-US', Dictionary> = {
  'zh-CN': zhCN,
  'en-US': enUS,
}
