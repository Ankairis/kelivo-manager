import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSampleFixture } from './test-utils'
import { computeStats } from '../src/lib/stats'

beforeEach(async () => { await loadSampleFixture() })

describe('computeStats', () => {
  it('统计卡片数值正确', async () => {
    const s = await computeStats()
    expect(s.conversationCount).toBeGreaterThan(0)
    expect(s.messageCount).toBeGreaterThan(0)
    expect(s.activeDays).toBeGreaterThan(0)
    expect(typeof s.totalTokens).toBe('number')
  })
  it('模型/提供商 Top 存在', async () => {
    const s = await computeStats()
    expect(Array.isArray(s.topModels)).toBe(true)
    expect(Array.isArray(s.topProviders)).toBe(true)
    if (s.topModels.length) expect(s.topModels[0]).toHaveProperty('count')
  })
  it('近 30 天序列长度固定', async () => {
    const s = await computeStats()
    expect(s.daily30).toHaveLength(30)
    expect(s.daily30[0]).toHaveProperty('date')
    expect(s.daily30[0]).toHaveProperty('count')
  })
  it('聚合数值精确（确定性 fixture）', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-07-31T12:00:00'))
    try {
      const s = await computeStats()
      expect(s.conversationCount).toBe(3)
      expect(s.messageCount).toBe(11)
      expect(s.totalTokens).toBe(29096)
      expect(s.activeDays).toBe(1)
      expect(s.topModels[0]).toEqual({ model: 'deepseek-v4-flash', count: 5 })
      expect(s.daily30[0].count).toBe(0)
      expect(s.daily30[29].count).toBe(11)
    } finally {
      vi.useRealTimers()
    }
  })
})
