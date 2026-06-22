import type { Candle } from '@hon/edgeloop-types'
import type { StrategyContext, IndicatorResult, RuleJudgement } from './types'
import type { RuleContext } from '../rules/types'
import { getIndicator } from '../indicators/registry'
import { getRule } from '../rules/registry'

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

    evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null {
      const rule = getRule(ruleId)
      const rctx = createRuleContext()
      return rule.evaluate(candles, params, rctx)
    },
  }
}

export function createRuleContext(): RuleContext {
  return {
    compute(indicatorId, candles, params) {
      const ind = getIndicator(indicatorId)
      return ind.compute(candles, params)
    },
  }
}
