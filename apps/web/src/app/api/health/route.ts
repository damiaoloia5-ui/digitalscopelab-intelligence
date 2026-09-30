import { NextResponse } from 'next/server'
import { HealthResponseSchema, type HealthResponse } from '@dsl-intelligence/shared'

export const dynamic = 'force-dynamic'

export function GET() {
  const body: HealthResponse = {
    status: 'ok',
    service: 'dsl-intelligence-web',
    version: '0.13.0',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }
  return NextResponse.json(HealthResponseSchema.parse(body))
}
