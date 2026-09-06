import express from 'express'
import helmet from 'helmet'
import { errorHandler } from './middleware/error-handler'
import { notFound } from './middleware/not-found'
import { requestId } from './middleware/request-id'
import { apiV1Router } from './routes'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(express.json({ limit: '1mb' }))
  app.use(requestId)
  app.use('/api/v1', apiV1Router)
  app.use(notFound)
  app.use(errorHandler)
  return app
}
