import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { SEMRESATTRS_SERVICE_NAME } from '@opentelemetry/semantic-conventions'
import type { TelemetryOptions } from './types'
import { getMetrics, getMetricsContentType, enableSystemMetrics } from './metrics'

let initialized = false

/**
 * 初始化 OpenTelemetry SDK
 *
 * - 注册全局 TracerProvider
 * - 可选配置采样率
 * - 可选启用系统指标（内存/CPU）
 * - 多次调用幂等
 *
 * @param opts - 初始化选项
 * @example
 * ```ts
 * import { initialize } from '@hon/trading-agents/telemetry'
 * initialize({ serviceName: 'scanner', systemMetrics: true })
 * ```
 */
export function initialize(opts: TelemetryOptions): void {
  if (initialized) return
  initialized = true

  const resource = resourceFromAttributes({
    [SEMRESATTRS_SERVICE_NAME]: opts.serviceName,
  })

  const provider = new NodeTracerProvider({
    resource,
  })

  provider.register()

  if (opts.systemMetrics) {
    enableSystemMetrics()
  }
}

/** Prometheus 指标文本 Content-Type */
export { getMetricsContentType }
/** Prometheus 指标文本 */
export { getMetrics }

/**
 * 查询是否已初始化
 * @returns 是否已调用过 initialize
 */
export function isInitialized(): boolean {
  return initialized
}
