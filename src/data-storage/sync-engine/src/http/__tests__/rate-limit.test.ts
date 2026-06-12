import { describe, it, expect } from 'vitest'
import { TokenBucket } from '../rate-limit'

describe('TokenBucket', () => {
  it('首次消费不等待', async () => {
    const bucket = new TokenBucket({ perMinute: 60 })
    const start = Date.now()
    await bucket.consume()
    expect(Date.now() - start).toBeLessThan(50)
  })

  it('耗尽令牌后等待', async () => {
    // 60/min = 1 token/s
    const bucket = new TokenBucket({ perMinute: 60 })
    // 消费 60 次耗尽桶
    for (let i = 0; i < 60; i++) {
      await bucket.consume()
    }
    const start = Date.now()
    // 第 61 次需等待 ~1s
    await bucket.consume()
    // 允许 ±200ms 误差
    expect(Date.now() - start).toBeGreaterThanOrEqual(800)
    expect(Date.now() - start).toBeLessThanOrEqual(1200)
  })

  it('批量消费多个令牌', async () => {
    // 6000/min = 100 tokens/s
    const bucket = new TokenBucket({ perMinute: 6000 })
    const start = Date.now()
    await bucket.consume(3)
    expect(Date.now() - start).toBeLessThan(50)
  })

  it('睡眠后补令牌', async () => {
    // 60/min = 1 token/s
    const bucket = new TokenBucket({ perMinute: 60 })
    // 耗尽 60 个令牌
    for (let i = 0; i < 60; i++) await bucket.consume()
    // 等待 2100ms 补充 2 个令牌（多等 100ms 防抖动）
    await new Promise(r => setTimeout(r, 2100))
    const start = Date.now()
    await bucket.consume(2)
    expect(Date.now() - start).toBeLessThan(50)
  })

  it('令牌数不超过容量上限', async () => {
    const bucket = new TokenBucket({ perMinute: 60 })
    // 等待 100 秒 → 应累积 100 个令牌，但容量仅 60
    await new Promise(r => setTimeout(r, 100))
    // 快速消费 60 次应全部不等待
    const start = Date.now()
    for (let i = 0; i < 60; i++) await bucket.consume()
    expect(Date.now() - start).toBeLessThan(50)
    // 第 61 次应等待
    const start2 = Date.now()
    await bucket.consume()
    expect(Date.now() - start2).toBeGreaterThanOrEqual(800)
  })

  it('默认消费 1 个令牌', async () => {
    const bucket = new TokenBucket({ perMinute: 60 })
    const start = Date.now()
    await bucket.consume() // 等同于 consume(1)
    expect(Date.now() - start).toBeLessThan(50)
  })
})
