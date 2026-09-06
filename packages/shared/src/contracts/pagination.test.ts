import { describe, expect, it } from 'vitest'
import { PageQuerySchema, offsetOf } from './pagination'

describe('PageQuerySchema', () => {
  it('缺省时回退默认值 page=1 pageSize=20', () => {
    const parsed = PageQuerySchema.parse({})
    expect(parsed).toEqual({ page: 1, pageSize: 20 })
  })

  it('字符串输入被 coerce 为数字', () => {
    expect(PageQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    })
  })

  it('pageSize 超过 100 拒绝（防拖库）', () => {
    expect(PageQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false)
  })

  it('offsetOf 计算正确', () => {
    expect(offsetOf({ page: 3, pageSize: 50 })).toBe(100)
  })
})
