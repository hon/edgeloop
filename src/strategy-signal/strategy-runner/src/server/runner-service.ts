import type { Strategy, StrategyEvent, StrategyOutput, StrategyStatus, Instruction } from '../core/types'
import type { StrategyLifecycle } from '../core/lifecycle'
import type { SymbolManager } from '../core/symbol-manager'
import type { EventBus } from '../core/event-bus'
import type { OutputEmitter } from '../output/emitter'
import { strategyRegistry, registerStrategy, unregisterStrategy, getStrategy, listStrategies } from '../core/registry'
import { createStrategyContext } from '../core/context'

/** 从事件中提取 symbol 字段（仅 CandleEvent 有；TimerEvent 返回空字符串） */
function extractSymbol(event: StrategyEvent): string {
  return event.type === 'candle' ? event.symbol : ''
}

/**
 * Continuous 模式策略运行时编排服务。
 *
 * 负责策略注册、生命周期管理、事件订阅/分发和输出发射。
 * 每个策略通过 onEvent 回调接收事件并返回指令/信号，由 Runner 统一封装为 StrategyOutput 发射。
 *
 * @example
 * ```ts
 * const runner = new RunnerService({
 *   lifecycle: createLifecycle(),
 *   symbolManager: createSymbolManager(),
 *   eventBus: createEventBus(),
 *   emitter: createOutputEmitter(),
 * })
 * runner.registerStrategy(myStrategy)
 * runner.attach('my-strat', ['OKX:BTC-USDT-SWAP'])
 * await runner.activate('my-strat')
 * ```
 */
export class RunnerService {
  private lifecycle: StrategyLifecycle
  private symbolManager: SymbolManager
  private eventBus: EventBus
  private emitter: OutputEmitter
  private sequences = new Map<string, number>()

  constructor(opts: {
    lifecycle: StrategyLifecycle
    symbolManager: SymbolManager
    eventBus: EventBus
    emitter: OutputEmitter
  }) {
    this.lifecycle = opts.lifecycle
    this.symbolManager = opts.symbolManager
    this.eventBus = opts.eventBus
    this.emitter = opts.emitter
  }

  /** 注册策略到全局注册表并初始化生命周期、序号计数器 */
  registerStrategy(strategy: Strategy): void {
    registerStrategy(strategy)
    this.lifecycle.register(strategy.id)
    this.sequences.set(strategy.id, 0)
  }

  /** 取消注册策略，同时取消所有事件订阅 */
  unregisterStrategy(id: string): void {
    unregisterStrategy(id)
    this.eventBus.unsubscribe(id)
    this.sequences.delete(id)
  }

  /** 按 ID 查找策略 */
  getStrategy(id: string): Strategy | undefined {
    return getStrategy(id)
  }

  /** 列出所有已注册策略 */
  listStrategies(): Strategy[] {
    return listStrategies()
  }

  // ── 标的管理 ──

  /** 为策略绑定标的列表（首次绑定，不覆盖已有） */
  attach(strategyId: string, symbols: string[]): void {
    this.symbolManager.attach(strategyId, symbols)
  }

  /** 更新策略的标的列表（覆盖式替换） */
  updateSymbols(strategyId: string, symbols: string[]): void {
    this.symbolManager.updateSymbols(strategyId, symbols)
  }

  /** 获取策略当前绑定的标的列表 */
  getSymbols(strategyId: string): string[] {
    return this.symbolManager.getSymbols(strategyId)
  }

  // ── 生命周期 ──

  /**
   * 激活策略（registered → active）。
   *
   * 会校验标的数量是否满足策略的 requiredSymbols 要求，不满足则抛出错误。
   * 激活后自动订阅事件并调用策略的 onActivate 钩子。
   *
   * @param strategyId - 策略 ID
   * @throws 策略未注册或标的数量不足
   */
  async activate(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    if (!strategy) throw new Error(`Strategy "${strategyId}" not found`)

    const symbols = this.symbolManager.getSymbols(strategyId)
    await this.lifecycle.activate({
      strategyId,
      requiredSymbols: strategy.requiredSymbols,
      symbolCount: symbols.length,
    })

    this.eventBus.subscribe(strategyId, strategy.subscriptions, symbols)
    await strategy.onActivate?.()
  }

  /** 暂停策略（active/error → paused），调用 onPause 钩子 */
  async pause(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.pause(strategyId)
    await strategy?.onPause?.()
  }

  /** 恢复策略（paused → active），调用 onResume 钩子并重置错误计数 */
  async resume(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.resume(strategyId)
    await strategy?.onResume?.()
  }

  /** 停止策略（任意状态 → stopped），取消事件订阅并调用 onStop 钩子 */
  async stop(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.stop(strategyId)
    this.eventBus.unsubscribe(strategyId)
    await strategy?.onStop?.()
  }

  /** 查询策略当前生命周期状态 */
  getStatus(strategyId: string): StrategyStatus {
    return this.lifecycle.getStatus(strategyId)
  }

  // ── 事件处理 ──

  /**
   * 处理策略事件（内部方法）。
   *
   * 仅当策略状态为 active 时执行评估：
   * 1. 创建策略上下文（含当前 symbol）
   * 2. 调用 strategy.onEvent(event, ctx)
   * 3. 封装结果为 StrategyOutput 并通过 emitter 发射
   * 4. 异常时记录错误并通过生命周期错误计数处理
   *
   * @param strategyId - 策略 ID
   * @param event - 策略事件
   */
  _processEvent(strategyId: string, event: StrategyEvent): void {
    const strategy = getStrategy(strategyId)
    if (!strategy) return

    const status = this.lifecycle.getStatus(strategyId)
    if (status !== 'active') return

    const seq = (this.sequences.get(strategyId) ?? 0) + 1
    this.sequences.set(strategyId, seq)

    const start = Date.now()

    try {
      const ctx = createStrategyContext({
        strategyId,
        symbol: extractSymbol(event),
      })

      const result = strategy.onEvent(event, ctx)
      const instructions: Instruction[] = result
        ? Array.isArray(result) ? result : [result]
        : []

      const output: StrategyOutput = {
        signals: [],
        instructions,
        diagnostics: [],
        metadata: {
          strategyId,
          triggerEvent: event.type,
          symbol: extractSymbol(event),
          evaluationDurationMs: Date.now() - start,
          timestamp: Date.now(),
          traceId: `${strategyId}-${seq}-${Date.now()}`,
          sequence: seq,
        },
      }

      this.emitter.emit(output)
    } catch (err) {
      this.lifecycle.recordError(strategyId)
      this.emitter.emit({
        signals: [],
        instructions: [],
        diagnostics: [{
          level: 'error',
          code: 'ON_EVENT_ERROR',
          message: (err as Error).message,
          timestamp: Date.now(),
        }],
        metadata: {
          strategyId,
          triggerEvent: event.type,
          symbol: extractSymbol(event),
          evaluationDurationMs: Date.now() - start,
          timestamp: Date.now(),
          traceId: `${strategyId}-err-${Date.now()}`,
          sequence: seq,
        },
      })
    }
  }
}
