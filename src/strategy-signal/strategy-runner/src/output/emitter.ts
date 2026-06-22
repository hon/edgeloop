import type { StrategyOutput } from '../core/types'

export type OutputCallback = (output: StrategyOutput) => void

export interface OutputEmitter {
  onOutput(cb: OutputCallback): void
  emit(output: StrategyOutput): void
}

export function createOutputEmitter(): OutputEmitter {
  const callbacks: OutputCallback[] = []

  return {
    onOutput(cb) { callbacks.push(cb) },
    emit(output) { callbacks.forEach(cb => cb(output)) },
  }
}
