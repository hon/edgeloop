import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { Candle, Interval } from '@hon/trading-agents-types'
import { getRule } from './rules'
import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'

/** 429 重试间隔（毫秒） */
const RETRY_DELAY = 1000

/** 最大重试次数 */
const MAX_RETRIES = 3

/** API 调用间隔（毫秒），避免触发限流 */
const API_DELAY = 100

/**
 * 使用指数退避执行 fetchHistorical，自动处理 429 限流错误。
 */
async function fetchWithRetry(
  plugin: DataSourcePlugin,
  query: Parameters<DataSourcePlugin['fetchHistorical']>[0],
  retries = MAX_RETRIES,
): Promise<import('@hon/trading-agents-types').MarketDataEvent[]> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await plugin.fetchHistorical(query)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const isRateLimited = message.includes('429') || /rate.?limit/i.test(message)

      if (isRateLimited && attempt < retries) {
        const delay = RETRY_DELAY * Math.pow(2, attempt)
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }
      throw error
    }
  }
  throw new Error('fetchHistorical 重试耗尽')
}

/**
 * 执行扫描。
 *
 * 对每个 symbol 拉取历史 K 线，顺序执行所有规则（AND 逻辑），
 * 返回全部规则通过的标的列表。
 *
 * @param plugin - 已连接的数据源插件
 * @param request - 扫描请求（不含 source 字段）
 * @returns 扫描结果
 */
export async function performScan(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse> {
  const matched: MatchedSymbol[] = []

  for (const symbol of request.symbols) {
    const events = await fetchWithRetry(plugin, {
      type: 'candle',
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })

    // 请求间隔，避免触发限流
    if (request.symbols.length > 10) {
      await new Promise((resolve) => setTimeout(resolve, API_DELAY))
    }

    const candles = events.map((e) => e.payload as Candle)

    const evidence: Record<string, string> = {}
    let allPassed = true

    for (const ruleConfig of request.rules) {
      const rule = getRule(ruleConfig.type)
      const result = rule.evaluate(candles, ruleConfig.params)

      if (result === null) {
        allPassed = false
        break
      }

      evidence[ruleConfig.type] = result
    }

    if (allPassed) {
      matched.push({
        symbol,
        name: symbol,
        interval: request.interval,
        evidence,
      })
    }
  }

  return { matched }
}

/** SSE 进度数据 */
export interface ScanProgress {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 发射器回调接口 */
export interface SSEEmitter {
  onProgress(progress: ScanProgress): void
  onMatched(symbol: MatchedSymbol): void
}

/**
 * 使用 SSE 发射器执行扫描，每处理完一个 symbol 推送一次进度。
 *
 * @param plugin - 已连接的数据源插件
 * @param request - 扫描请求（不含 source 字段）
 * @param emitter - SSE 事件发射器回调
 * @returns 匹配的标的总数
 */
export async function performScanStreamed(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
  emitter: SSEEmitter,
): Promise<number> {
  const matched: MatchedSymbol[] = []
  const total = request.symbols.length

  for (let i = 0; i < total; i++) {
    const symbol = request.symbols[i]
    const events = await fetchWithRetry(plugin, {
      type: 'candle',
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })

    if (total > 10) {
      await new Promise((resolve) => setTimeout(resolve, API_DELAY))
    }

    const candles = events.map((e) => e.payload as Candle)

    const evidence: Record<string, string> = {}
    let allPassed = true

    for (const ruleConfig of request.rules) {
      const rule = getRule(ruleConfig.type)
      const result = rule.evaluate(candles, ruleConfig.params)

      if (result === null) {
        allPassed = false
        break
      }

      evidence[ruleConfig.type] = result
    }

    if (allPassed) {
      matched.push({ symbol, name: symbol, interval: request.interval, evidence })
      emitter.onMatched({ symbol, name: symbol, interval: request.interval, evidence })
    }

    emitter.onProgress({
      scanned: i + 1,
      total,
      matched: matched.length,
      percent: Math.round(((i + 1) / total) * 100),
    })
  }

  return matched.length
}
