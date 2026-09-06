import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { ERROR_CODES } from '@dsl-intelligence/shared'
import { logger } from '../lib/logger'

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // Express 通过四参签名识别错误中间件，next 必须保留
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request',
        details: err.issues.map((i) => ({ path: i.path, message: i.message })),
      },
    })
    return
  }

  logger.error({ err }, 'Unhandled error')
  res.status(500).json({
    error: { code: ERROR_CODES.INTERNAL, message: 'Internal server error' },
  })
}
