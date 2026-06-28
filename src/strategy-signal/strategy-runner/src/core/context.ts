import type { Candle } from '@hon/edgeloop-types'
import type { StrategyContext, IndicatorResult, FactorValue } from './types'
import type { RuleContext } from '../rules/types'
import { getIndicator } from '../indicators/registry'
import { getRule } from '../rules/registry'

/**
 * 创建策略上下文，注入到每次 onEvent 调用。
 *
 * 提供跨调用状态存储、共享数据访问、Indicator 和 Rule 调用能力。
 *
 * @param opts.strategyId - 策略 ID
 * @param opts.symbol - 当前评估的标的
 * @param opts.sharedData - 可选的共享数据 Map（如历史 K 线缓存），不传则新建空 Map
 * @returns 策略上下文对象
 */
export function createStrategyContext(opts: {
  strategyId: string
  symbol: string
  sharedData?: Map<string, unknown>
}): StrategyContext {
  const state = new Map<string, unknown>()
  const sharedData = opts.sharedData ?? new Map()

  const computeFn = (indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult => {
    const ind = getIndicator(indicatorId)
    return ind.compute(candles, params)
  }

  return {
    symbol: opts.symbol,
    strategyId: opts.strategyId,

    getState<T>() {
      return state.get('_strategy_state') as T | undefined
    },

    setState<T>(s: T) {
      state.set('_strategy_state', s)
    },

    getSharedData<T>(key: string) {
      return sharedData.get(key) as T | undefined
    },

    compute: computeFn,

    evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): FactorValue | null {
      const rule = getRule(ruleId)
      const rctx = createRuleContext(0, 5, opts.symbol)
      return rule.evaluate(candles, params, rctx)
    },
  }
}

/**
 * 创建规则上下文，用于 Rule.evaluate 内部调用 Indicator 计算和 Rule 评估。
 *
 * @param depth - 当前递归深度（首次调用传 0 或不传）
 * @param maxDepth - 最大递归深度，默认 5。达到上限后 `evaluateRule()` 返回 null
 * @returns 规则上下文
 */
export function createRuleContext(depth = 0, maxDepth = 5, symbol?: string): RuleContext {
  return {
    symbol,
    compute(indicatorId, candles, params) {
      const ind = getIndicator(indicatorId)
      return ind.compute(candles, params)
    },

    evaluateRule(ruleId, candles, params) {
      if (depth >= maxDepth) return null
      const rule = getRule(ruleId)
      const rctx = createRuleContext(depth + 1, maxDepth, symbol)
      return rule.evaluate(candles, params, rctx)
    },
  }
}
