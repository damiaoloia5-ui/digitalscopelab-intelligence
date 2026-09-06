import type { Request, Response } from 'express'
import { ERROR_CODES, type ErrorEnvelope } from '@dsl-intelligence/shared'

export function notFound(_req: Request, res: Response): void {
  const body: ErrorEnvelope = {
    error: { code: ERROR_CODES.NOT_FOUND, message: 'Resource not found' },
  }
  res.status(404).json(body)
}
