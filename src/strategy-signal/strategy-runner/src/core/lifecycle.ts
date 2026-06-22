import type { StrategyStatus } from './types'

interface ActivateCheck {
  strategyId: string
  requiredSymbols: 'single' | 'multi'
  symbolCount: number
}

/**
 * 策略生命周期状态机接口。
 *
 * 管理策略从 registered → active → paused/error → stopped 的状态转换。
 * 内置连续错误计数与自动停止保护。
 */
export interface StrategyLifecycle {
  /** 注册策略初始状态（registered） */
  register(id: string): void
  /** 激活策略（registered → active），会校验标的数量是否满足要求 */
  activate(check: ActivateCheck): Promise<void>
  /** 暂停策略（active/error → paused） */
  pause(id: string): Promise<void>
  /** 恢复策略（paused → active）并重置错误计数 */
  resume(id: string): Promise<void>
  /** 停止策略（任意状态 → stopped） */
  stop(id: string): Promise<void>
  /** 查询策略当前状态 */
  getStatus(id: string): StrategyStatus
  /** 记录一次执行错误，连续错误达到阈值时自动停止 */
  recordError(id: string): void
  /** 重置错误计数（通常在 resume 时自动调用） */
  resetErrors(id: string): void
}

/**
 * 创建策略生命周期状态机实例。
 *
 * @param opts.maxConsecutiveErrors - 连续错误阈值，达到后自动停止策略（默认 3）
 * @example
 * ```ts
 * const lifecycle = createLifecycle({ maxConsecutiveErrors: 5 })
 * lifecycle.register('my-strat')
 * await lifecycle.activate({ strategyId: 'my-strat', requiredSymbols: 'single', symbolCount: 1 })
 * ```
 */
export function createLifecycle(opts?: { maxConsecutiveErrors?: number }): StrategyLifecycle {
  const statuses = new Map<string, StrategyStatus>()
  const errorCounts = new Map<string, number>()
  const maxErrors = opts?.maxConsecutiveErrors ?? 3

  return {
    register(id) {
      statuses.set(id, 'registered')
      errorCounts.set(id, 0)
    },

    async activate(check) {
      const { strategyId, requiredSymbols, symbolCount } = check
      if (requiredSymbols === 'single' && symbolCount < 1) {
        throw new Error(`Strategy "${strategyId}" requires at least 1 symbol, got ${symbolCount}`)
      }
      if (requiredSymbols === 'multi' && symbolCount < 1) {
        throw new Error(`Strategy "${strategyId}" requires at least 1 symbol, got ${symbolCount}`)
      }
      statuses.set(strategyId, 'active')
      errorCounts.set(strategyId, 0)
    },

    async pause(id) {
      const s = statuses.get(id)
      if (s === 'active' || s === 'error') {
        statuses.set(id, 'paused')
      }
    },

    async resume(id) {
      if (statuses.get(id) === 'paused') {
        statuses.set(id, 'active')
        errorCounts.set(id, 0)
      }
    },

    async stop(id) {
      statuses.set(id, 'stopped')
    },

    getStatus(id) {
      return statuses.get(id) ?? 'stopped'
    },

    recordError(id) {
      const count = (errorCounts.get(id) ?? 0) + 1
      errorCounts.set(id, count)
      statuses.set(id, 'error')
      if (count >= maxErrors) {
        statuses.set(id, 'stopped')
      }
    },

    resetErrors(id) {
      errorCounts.set(id, 0)
    },
  }
}
