import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { Candle, Interval } from '@hon/trading-agents-types'
import { getRule } from './rules'
import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'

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
    const events = await plugin.fetchHistorical({
      type: 'candle',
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
