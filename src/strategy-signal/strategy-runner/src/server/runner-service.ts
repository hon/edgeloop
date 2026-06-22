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

  registerStrategy(strategy: Strategy): void {
    registerStrategy(strategy)
    this.lifecycle.register(strategy.id)
    this.sequences.set(strategy.id, 0)
  }

  unregisterStrategy(id: string): void {
    unregisterStrategy(id)
    this.eventBus.unsubscribe(id)
    this.sequences.delete(id)
  }

  getStrategy(id: string): Strategy | undefined {
    return getStrategy(id)
  }

  listStrategies(): Strategy[] {
    return listStrategies()
  }

  // ── 标的管理 ──
  attach(strategyId: string, symbols: string[]): void {
    this.symbolManager.attach(strategyId, symbols)
  }

  updateSymbols(strategyId: string, symbols: string[]): void {
    this.symbolManager.updateSymbols(strategyId, symbols)
  }

  getSymbols(strategyId: string): string[] {
    return this.symbolManager.getSymbols(strategyId)
  }

  // ── 生命周期 ──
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

  async pause(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.pause(strategyId)
    await strategy?.onPause?.()
  }

  async resume(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.resume(strategyId)
    await strategy?.onResume?.()
  }

  async stop(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.stop(strategyId)
    this.eventBus.unsubscribe(strategyId)
    await strategy?.onStop?.()
  }

  getStatus(strategyId: string): StrategyStatus {
    return this.lifecycle.getStatus(strategyId)
  }

  // ── 事件处理 ──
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
