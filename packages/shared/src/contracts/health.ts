import { z } from 'zod'

/** 健康端点契约（server /api/v1/health 与 web /api/health 共用） */
export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  version: z.string(),
  uptimeSeconds: z.number().int().nonnegative(),
  timestamp: z.string(),
})

export type HealthResponse = z.infer<typeof HealthResponseSchema>
