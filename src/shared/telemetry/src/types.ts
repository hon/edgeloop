/** 初始化选项 */
export interface TelemetryOptions {
  /** 服务名称（必填） */
  serviceName: string
  /** OTEL Exporter 端点（可选，默认不导出） */
  exporterEndpoint?: string
  /** 采样率 0-1（默认 1.0） */
  samplingRatio?: number
  /** 是否启用系统指标（默认 false） */
  systemMetrics?: boolean
}

/** W3C TraceContext 解析结果 */
export interface TraceContext {
  /** 16 字节 HEX，32 字符 */
  traceId: string
  /** 8 字节 HEX，16 字符 */
  spanId: string
  /** 01 或 00 */
  traceFlags: string
}

/** HTTP 请求标签 */
export interface RequestLabels {
  method: string
  path: string
  statusCode: number
}
