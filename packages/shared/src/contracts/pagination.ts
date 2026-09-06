import { z } from 'zod'

/** 列表分页查询参数（page 从 1 起，pageSize 1–100） */
export const PageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

export type PageQuery = z.infer<typeof PageQuerySchema>

export function offsetOf(query: PageQuery): number {
  return (query.page - 1) * query.pageSize
}
