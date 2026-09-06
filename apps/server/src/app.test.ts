import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { HealthResponseSchema } from '@dsl-intelligence/shared'
import { createApp } from './app'

const app = createApp()

describe('server app', () => {
  it('GET /api/v1/health 返回契约合法的健康负载', async () => {
    const res = await request(app).get('/api/v1/health').expect(200)
    const parsed = HealthResponseSchema.parse(res.body)
    expect(parsed.service).toBe('dsl-intelligence-server')
  })

  it('GET /api/v1/health/ready 返回 ok 与检查项', async () => {
    const res = await request(app).get('/api/v1/health/ready').expect(200)
    expect(res.body.status).toBe('ok')
    expect(Array.isArray(res.body.checks)).toBe(true)
  })

  it('未知 API 路径返回 404 错误信封', async () => {
    const res = await request(app).get('/api/v1/nope').expect(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })

  it('响应携带 X-Request-Id', async () => {
    const res = await request(app).get('/api/v1/health').expect(200)
    expect(res.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
  })
})
