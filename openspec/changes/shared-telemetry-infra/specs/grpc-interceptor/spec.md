## ADDED Requirements

### Requirement: gRPC 客户端拦截器

系统 SHALL 提供 gRPC 客户端拦截器接口定义和存根实现，自动在 gRPC 出站调用中注入 `trace_id`。

- 客户端拦截器 SHALL 从当前 ALS 上下文获取 `trace_id` 和 `span_id`
- 客户端拦截器 SHALL 将 `traceparent` 写入 gRPC call metadata（key: `traceparent`）
- 客户端拦截器 SHALL 在 metadata 中添加 `x-trace-id` 字段（纯 `trace_id` 值，方便日志查询）
- 客户端拦截器 SHALL 记录每个 gRPC 调用的延迟到 Prometheus 直方图（指标名：`grpc_client_duration_ms`）
- 提供 `createGrpcClientInterceptor()` 工厂函数，返回与 `@grpc/grpc-js` 兼容的拦截器函数

#### Scenario: 客户端拦截器注入 traceparent 到 metadata

- **WHEN** 在 `runInSpan('grpc-call', () => { const interceptor = createGrpcClientInterceptor(); /* 构造拦截器 */ })` 中执行
- **THEN** 出站 gRPC call 的 metadata 中包含 `traceparent` 和 `x-trace-id` 字段

#### Scenario: 客户端拦截器记录延迟

- **WHEN** gRPC 调用完成（成功或失败）
- **THEN** `grpc_client_duration_ms` 记录该调用耗时

### Requirement: gRPC 服务端拦截器

系统 SHALL 提供 gRPC 服务端拦截器接口定义和存根实现，自动从入站 gRPC 请求中提取 `trace_id` 并创建新 Span。

- 服务端拦截器 SHALL 从 gRPC call metadata 中读取 `traceparent` 字段
- 如果 metadata 中包含 `traceparent`，SHALL 以传入的 `trace_id` 为父创建新 Span
- 如果 metadata 中不包含 `traceparent`，SHALL 生成新的 `trace_id`
- 服务端拦截器 SHALL 记录每个 gRPC 调用的延迟到 Prometheus 直方图（指标名：`grpc_server_duration_ms`）
- 提供 `createGrpcServerInterceptor()` 工厂函数

#### Scenario: 服务端拦截器从 metadata 提取 traceparent

- **WHEN** gRPC 请求的 metadata 包含 `traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`
- **THEN** 新 Span 的 `trace_id` 为 `0af7651916cd43dd8448eb211c80319c`
