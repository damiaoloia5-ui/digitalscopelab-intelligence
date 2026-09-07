import { createHash, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'

/**
 * api-server ↔ intelligence-server 服务令牌守卫（INT-003）。
 * timing-safe 比较（两侧先 sha256 定长化）；生产密钥为默认值时 env 守卫已阻止启动。
 */
export function requireServiceToken(expectedToken: string) {
  const expectedDigest = createHash('sha256').update(expectedToken, 'utf8').digest()
  return (req: Request, res: Response, next: NextFunction): void => {
    const provided = req.header('x-service-token')
    if (!provided) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'missing X-Service-Token' } })
      return
    }
    const providedDigest = createHash('sha256').update(provided, 'utf8').digest()
    if (!timingSafeEqual(expectedDigest, providedDigest)) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'invalid service token' } })
      return
    }
    next()
  }
}
