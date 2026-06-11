import client from 'prom-client'
import type { RequestLabels } from './types'

const register = client.register

/** HTTP 请求跟踪器 */
export interface RequestTracker {
  /**
   * 开始计时，返回结束函数
   * @returns 调用时传入标签并记录指标的函数
   */
  startTimer(): (labels: RequestLabels) => void
}

/**
 * 创建 HTTP 请求跟踪器
 *
 * 自动注册以下指标：
 * - `http_requests_total` — 请求计数（label: method, path, status）
 * - `http_request_duration_ms` — 请求耗时直方图（bucket: 5~5000ms）
 *
 * @returns RequestTracker 实例
 * @example
 * ```ts
 * const tracker = createRequestTracker()
 * const end = tracker.startTimer()
 * // ... 处理请求 ...
 * end({ method: 'GET', path: '/api/scan', statusCode: 200 })
 * ```
 */
export function createRequestTracker(): RequestTracker {
  const totalCounter = new client.Counter({
    name: 'http_requests_total',
    help: 'Total HTTP requests',
    labelNames: ['method', 'path', 'status'] as const,
    registers: [register],
  })

  const durationHistogram = new client.Histogram({
    name: 'http_request_duration_ms',
    help: 'HTTP request duration in milliseconds',
    labelNames: ['method', 'path', 'status'] as const,
    buckets: [5, 10, 50, 100, 200, 500, 1000, 2000, 5000],
    registers: [register],
  })

  return {
    startTimer(): (labels: RequestLabels) => void {
      const end = durationHistogram.startTimer()
      return (labels: RequestLabels) => {
        const status = String(labels.statusCode)
        totalCounter.inc({ method: labels.method, path: labels.path, status })
        end({ method: labels.method, path: labels.path, status })
      }
    },
  }
}

/**
 * 启用 Node.js 进程系统指标
 *
 * 注册指标：
 * - `process_memory_heap_bytes` — 堆内存使用量（bytes，Gauge）
 * - `process_cpu_seconds_total` — 累计 CPU 使用时间（seconds，Gauge，user+system）
 */
export function enableSystemMetrics(): void {
  new client.Gauge({
    name: 'process_memory_heap_bytes',
    help: 'Node.js heap memory usage in bytes',
    collect() {
      const usage = process.memoryUsage()
      this.set(usage.heapUsed)
    },
    registers: [register],
  })

  new client.Gauge({
    name: 'process_cpu_seconds_total',
    help: 'Total user and system CPU time spent in seconds',
    collect() {
      const cpu = process.cpuUsage()
      this.set((cpu.user + cpu.system) / 1_000_000)
    },
    registers: [register],
  })
}

/**
 * 获取 Prometheus 格式的指标文本
 * @returns Promise<string> Prometheus 文本格式
 */
export async function getMetrics(): Promise<string> {
  return register.metrics()
}

/**
 * 获取 Prometheus 文本格式的 Content-Type
 * @returns `text/plain; version=0.0.4`
 */
export function getMetricsContentType(): string {
  return register.contentType
}
