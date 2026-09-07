/**
 * Tools 关联钩子（M5）：按分类 slug 推荐生态工具。
 * 规则 12（生态）：未上线工具不出现——数组留空即整区隐藏，
 * 工具上线后在 Main 产品矩阵登记并在此填入真实链接。
 */
export interface EcosystemTool {
  name: string
  url: string
  descriptionZh: string
  descriptionEn: string
}

export const CATEGORY_TOOLS: Record<string, EcosystemTool[]> = {}

export function toolsForCategory(slug: string | undefined): EcosystemTool[] {
  if (!slug) return []
  return CATEGORY_TOOLS[slug] ?? []
}
