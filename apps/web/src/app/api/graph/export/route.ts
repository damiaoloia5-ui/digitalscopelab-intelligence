import { NextResponse } from 'next/server'
import { exportGraph } from '@/lib/data/ecosystem'

export const revalidate = 300

/** Diagram 关联契约端点：实体图谱 nodes/edges 导出（公开，可缓存）。 */
export async function GET() {
  const result = await exportGraph(100).catch(() => ({
    format: 'dsl-intelligence/graph-export@1',
    nodes: [],
    edges: [],
  }))
  return NextResponse.json(result, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
