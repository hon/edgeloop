import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import { BatchSpanProcessor, TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace-base'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { SEMRESATTRS_SERVICE_NAME } from '@opentelemetry/semantic-conventions'
import type { TelemetryOptions } from './types'
import { getMetrics, getMetricsContentType, enableSystemMetrics } from './metrics'

let initialized = false

/**
 * 初始化 OpenTelemetry SDK
 *
 * - 注册全局 TracerProvider
 * - 支持 OTLP 导出（需安装 `@opentelemetry/exporter-trace-otlp-http`）
 * - 支持采样率配置（`TraceIdRatioBasedSampler`）
 * - 可选启用系统指标（内存/CPU）
 * - 多次调用幂等
 *
 * @param opts - 初始化选项
 * @example
 * ```ts
 * import { initialize } from '@hon/trading-agents/telemetry'
 * initialize({ serviceName: 'scanner', samplingRatio: 0.1, systemMetrics: true })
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
    sampler:
      opts.samplingRatio !== undefined
        ? new TraceIdRatioBasedSampler(opts.samplingRatio)
        : undefined,
  })

  // OTLP 导出（可选，需安装对应 exporter 包）
  if (opts.exporterEndpoint) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http')
      ;(provider as any).addSpanProcessor(
        new BatchSpanProcessor(new OTLPTraceExporter({ url: opts.exporterEndpoint })),
      )
    } catch {
      console.warn(
        `[telemetry] 未找到 @opentelemetry/exporter-trace-otlp-http，跳过 OTLP 导出。` +
          `安装此包以启用 trace 导出：pnpm add -D @opentelemetry/exporter-trace-otlp-http`,
      )
    }
  }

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
