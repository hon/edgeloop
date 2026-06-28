import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Interval, Candle } from '@hon/edgeloop-types'
import type { OneShotRequest, OneShotResult, OneShotMatchedSymbol, SignalAssessment } from '../core/types'
import { toSignal } from '../core/types'
import { getRule } from '../rules/registry'
import { createRuleContext } from '../core/context'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { registerCryptoRules } from '../rules/custom/crypto'
import { registerASharesRules } from '../rules/custom/a-shares'

/**
 * 确保内置指标和规则已注册（幂等）。
 * 若注册表中已存在则跳过，不会因重复注册抛出异常。
 */
let initialized = false
function ensureInitialized(): void {
  if (initialized) return
  try { registerBuiltinIndicators() } catch (e) {
    if (!(e instanceof Error && e.message.includes('already registered'))) {
      console.warn('[one-shot] Failed to register indicators:', e)
    }
  }
  try { registerBuiltinRules() } catch (e) {
    if (!(e instanceof Error && e.message.includes('already registered'))) {
      console.warn('[one-shot] Failed to register rules:', e)
    }
  }
  try { registerCryptoRules() } catch (e) {
    if (!(e instanceof Error && e.message.includes('already registered'))) {
      console.warn('[one-shot] Failed to register crypto rules:', e)
    }
  }
  try { registerASharesRules() } catch (e) {
    if (!(e instanceof Error && e.message.includes('already registered'))) {
      console.warn('[one-shot] Failed to register a-shares rules:', e)
    }
  }
  initialized = true
}

/**
 * 一次性扫描实现。
 *
 * 从 PgDataStore 拉取指定时间范围的 K 线，逐标的执行规则，
 * 返回全部规则通过的标的列表（AND 逻辑）。
 *
 * @throws RangeError 当 (to - from) 超过 7 天窗口
 */
export async function runOneShot(store: PgDataStore, request: OneShotRequest): Promise<OneShotResult> {
  ensureInitialized()

  // 窗口由调用端控制，不再设置上限；过大窗口仅影响查询耗时，不会导致数据错误
  if (request.to <= request.from) {
    throw new RangeError(`查询窗口无效: from=${request.from} >= to=${request.to}`)
  }

  const start = Date.now()
  const matched: OneShotMatchedSymbol[] = []

  for (const symbol of request.symbols) {
    const events = await store.query({
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })
    const candles = events.map(e => e.payload as Candle)

    if (candles.length === 0) continue

    const rctx = createRuleContext(0, 5, symbol)
    const signals: SignalAssessment[] = []
    let allPassed = true

    for (const ruleId of request.ruleIds) {
      const rule = getRule(ruleId)
      const params = request.params?.[ruleId] ?? {}
      const fv = rule.evaluate(candles, params, rctx)

      if (!fv || toSignal(fv) === 0) {
        allPassed = false
        break
      }

      signals.push({
        factorId: fv.factorId,
        factorName: rule.name,
        value: fv.value,
        confidence: fv.confidence,
        evidence: fv.evidence,
        params: fv.params,
        evaluatedAt: fv.timestamp,
      })
    }

    if (allPassed) {
      matched.push({ symbol, signals })
    }
  }

  return { matched, durationMs: Date.now() - start }
}
