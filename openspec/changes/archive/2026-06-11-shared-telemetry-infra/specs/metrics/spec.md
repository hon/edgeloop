## ADDED Requirements

### Requirement: Prometheus 指标注册表

系统 SHALL 使用 `prom-client` 提供 Prometheus 指标采集能力。

- 使用 `prom-client` 的全局默认注册表
- 提供 `getMetricsContentType()` 返回 Prometheus 文本格式的 Content-Type
- 提供 `getMetrics()` 返回 Prometheus 格式的指标文本字符串

#### Scenario: 获取指标文本

- **WHEN** 调用 `getMetrics()`
- **THEN** 返回 Prometheus 文本格式字符串，包含已注册的所有指标

### Requirement: HTTP 请求指标

系统 SHALL 提供 `createRequestTracker()` 工厂函数，返回请求跟踪器，自动记录 HTTP 请求的耗时和计数。

- 记录 `http_requests_total` 计数器（label: `method`, `path`, `status`）
- 记录 `http_request_duration_ms` 直方图（label: `method`, `path`, `status`，bucket: `[5, 10, 50, 100, 200, 500, 1000, 2000, 5000]`）
- `startTimer()` 返回一个函数，调用该函数并传入 `{ method, path, statusCode }` 时结束计时并记录

#### Scenario: 记录一次请求

- **WHEN** 创建 tracker，调用 `const end = tracker.startTimer()`，然后执行 `end({ method: 'GET', path: '/api/scan', statusCode: 200 })`
- **THEN** `http_requests_total{method="GET",path="/api/scan",status="200"}` 值增加 1，`http_request_duration_ms` 增加一条观测

### Requirement: 可选系统指标

系统 SHALL 支持启用 Node.js 进程系统指标（可选，默认不开启）。

- 提供 `enableSystemMetrics()` 函数，注册以下指标：
  - `process_memory_heap_bytes`（Node.js 堆内存使用量）
  - `process_cpu_percent`（进程 CPU 使用率）
- 通过 `initialize` 的 `systemMetrics` 选项控制是否启用

#### Scenario: 启用系统指标

- **WHEN** `initialize({ ..., systemMetrics: true })` 后调用 `getMetrics()`
- **THEN** 输出中包含 `process_memory_heap_bytes` 和 `process_cpu_percent`
