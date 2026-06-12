/** sleep 工具函数 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/** 限速配置 */
export interface RateLimitConfig {
  /** 每分钟最大请求数 */
  perMinute: number
}

/**
 * 令牌桶限速器。
 *
 * 以固定速率填充令牌，消费前先检查是否有可用令牌。
 * 无令牌时等待至下一个令牌生成。睡眠返回后重新填充令牌，
 * 计入睡眠期间生成的令牌。
 *
 * @example
 * ```ts
 * const bucket = new TokenBucket({ perMinute: 60 })
 * await bucket.consume() // 等待（如需要）后消费 1 个令牌
 * ```
 */
export class TokenBucket {
  private tokens: number
  private lastRefill: number
  private readonly capacity: number
  private readonly fillRate: number // tokens per millisecond

  constructor(config: RateLimitConfig) {
    this.capacity = config.perMinute
    this.fillRate = config.perMinute / 60_000 // tokens/ms
    this.tokens = this.capacity
    this.lastRefill = Date.now()
  }

  /**
   * 消费 count 个令牌。如当前无可用令牌，等待至足够令牌生成后消费。
   *
   * 睡眠返回后会重新填充令牌，确保睡眠期间生成的令牌被计入。
   *
   * @param count - 需要消费的令牌数量（默认 1）
   */
  async consume(count = 1): Promise<void> {
    this.refill()
    if (this.tokens >= count) {
      this.tokens -= count
      return
    }
    // 等待剩余所需令牌
    const deficit = count - this.tokens
    const waitMs = Math.ceil(deficit / this.fillRate)
    await sleep(waitMs)
    // 关键：睡眠后重新填充，计入睡眠期间累积的令牌
    this.refill()
    this.tokens -= count
  }

  private refill(): void {
    const now = Date.now()
    const elapsed = now - this.lastRefill
    const newTokens = elapsed * this.fillRate
    this.tokens = Math.min(this.capacity, this.tokens + newTokens)
    this.lastRefill = now
  }
}
