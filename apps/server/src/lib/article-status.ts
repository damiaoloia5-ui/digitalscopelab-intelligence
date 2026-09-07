import type { ArticleStatus } from '@dsl-intelligence/database'

export type ModerateAction = 'PUBLISH' | 'REJECT' | 'ARCHIVE'

/** Article 状态机（DATABASE_DESIGN §4）。纯函数，服务层与测试共用。 */
export function nextArticleStatus(
  current: ArticleStatus,
  action: ModerateAction,
): ArticleStatus | null {
  switch (action) {
    case 'PUBLISH':
      // 只有 AI 富化完成的内容可发布（公开端只读 PUBLISHED）
      return current === 'ENRICHED' ? 'PUBLISHED' : null
    case 'REJECT':
      return current === 'INGESTED' || current === 'ENRICHED' ? 'REJECTED' : null
    case 'ARCHIVE':
      return current === 'PUBLISHED' || current === 'REJECTED' ? 'ARCHIVED' : null
    default:
      return null
  }
}
