## ADDED Requirements

### Requirement: TraceId 生成

系统 SHALL 提供符合 W3C TraceContext 标准的 `trace_id` 生成函数。

- 生成的 `trace_id` SHALL 为 16 字节随机值，编码为 32 字符小写十六进制字符串
- 生成的 `span_id` SHALL 为 8 字节随机值，编码为 16 字符小写十六进制字符串
- 生成的 `traceparent` 头 SHALL 符合 W3C `00-{trace_id}-{span_id}-{trace_flags}` 格式
- 支持从外部传入的 `traceparent` 字符串解析恢复 `trace_id` 和 `span_id`

#### Scenario: 生成新的 TraceId

- **WHEN** 调用 `generateTraceId()`
- **THEN** 返回 32 字符小写十六进制字符串，符合 W3C trace_id 格式

#### Scenario: 生成 SpanId

- **WHEN** 调用 `generateSpanId()`
- **THEN** 返回 16 字符小写十六进制字符串

#### Scenario: 从 traceparent 解析 context

- **WHEN** 传入 `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`
- **THEN** 正确解析出 trace_id=`0af7651916cd43dd8448eb211c80319c`，span_id=`b7ad6b7169203331`，trace_flags=`01`

### Requirement: AsyncLocalStorage 上下文传播

系统 SHALL 基于 `AsyncLocalStorage` 提供隐式上下文传播，使得同一异步链路中的代码无需显式传递 `trace_id` 参数即可获取当前追踪上下文。

- 提供 `runInSpan(name, fn)` 函数，自动创建 Span、注入 ALS 上下文
- 提供 `getTraceId()` 函数，返回当前 ALS 上下文中的 `trace_id`（无上下文时返回空字符串）
- 提供 `getCurrentSpan()` 函数，返回当前 ALS 上下文中的 Span 对象
- 支持嵌套 Span——子 Span 自动以当前 Span 为父

#### Scenario: 在 Span 上下文中获取 TraceId

- **WHEN** 在 `runInSpan('test', () => getTraceId())` 中调用
- **THEN** 返回非空字符串

#### Scenario: 在 Span 上下文外获取 TraceId 返回空

- **WHEN** 在 `runInSpan` 外部调用 `getTraceId()`
- **THEN** 返回空字符串 `''`

#### Scenario: 嵌套 Span 形成父子关系

- **WHEN** 在 `runInSpan('parent', () => runInSpan('child', cb))` 中执行
- **THEN** 子 Span 的 `parentSpanId` 等于父 Span 的 `spanId`

### Requirement: 初始化函数

系统 SHALL 提供 `initialize(opts)` 函数，完成 OpenTelemetry SDK 的启动配置。

- 接受 `serviceName` 参数（字符串，必填）
- 接受 `exporterEndpoint` 参数（字符串，可选，默认不导出）
- 接受 `samplingRatio` 参数（0-1 数值，可选，默认 1.0）
- 调用后注册全局 `TracerProvider`
- 多次调用 SHALL 为幂等操作（第二次调用不重新初始化）

#### Scenario: 基本初始化

- **WHEN** 调用 `initialize({ serviceName: 'my-service' })`
- **THEN** 全局 TracerProvider 已注册，可通过 `@opentelemetry/api` 获取

#### Scenario: 重复初始化幂等

- **WHEN** 连续两次调用 `initialize({ serviceName: 'svc' })`
- **THEN** 第二次调用不抛异常，全局状态不变
