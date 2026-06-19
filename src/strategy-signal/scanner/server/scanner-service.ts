import type { LocalDataStore, PgDataStore } from '@hon/trading-agents/market-data'

type DataStore = LocalDataStore | PgDataStore
import type { Candle, Interval } from '@hon/trading-agents-types'
import { getRule } from './rules'
import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'

/**
 * 执行扫描。
 *
 * 对每个 symbol 从数据存储拉取历史 K 线，顺序执行所有规则（AND 逻辑），
 * 返回全部规则通过的标的列表。
 *
 * @param store - 数据存储实例（LocalDataStore 或 PgDataStore）
 * @param request - 扫描请求（不含 source 字段）
 * @returns 扫描结果
 */
export async function performScan(
  store: DataStore,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse> {
  const matched: MatchedSymbol[] = []

  for (const symbol of request.symbols) {
    const events = await store.query({
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })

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
 * @param store - 数据存储实例（LocalDataStore 或 PgDataStore）
 * @param request - 扫描请求（不含 source 字段）
 * @param emitter - SSE 事件发射器回调
 * @returns 匹配的标的总数
 */
export async function performScanStreamed(
  store: DataStore,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
  emitter: SSEEmitter,
): Promise<number> {
  const matched: MatchedSymbol[] = []
  const total = request.symbols.length

  for (let i = 0; i < total; i++) {
    const symbol = request.symbols[i]
    const events = await store.query({
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })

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
