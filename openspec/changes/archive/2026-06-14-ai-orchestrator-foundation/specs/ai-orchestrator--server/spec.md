## ADDED Requirements

### Requirement: Fastify 服务骨架

编排层 SHALL 基于 Fastify 构建，初始化时调用 `shared/telemetry` 的 `initialize()` 和 `setupTelemetry(app)`。启动时注册健康检查端点。

#### Scenario: 服务启动
- **WHEN** 编排层服务启动
- **THEN** 遥测初始化完成，Fastify 实例监听配置端口

#### Scenario: 健康检查
- **WHEN** GET `/health`
- **THEN** 返回 `{ status: 'ok', timestamp: <Unix ms> }`

### Requirement: Scanner API 代理

编排层 SHALL 通过 HTTP Client 对接现有 Scanner 服务，提供统一的扫描入口。

#### Scenario: 同步扫描（指定标的）
- **WHEN** POST `/api/v1/scan` 且 body 中 `symbols` 非空
- **THEN** 编排层调用 Scanner `POST /scan`，透传响应回客户端

#### Scenario: 同步扫描（全量）
- **WHEN** POST `/api/v1/scan` 且 body 中 `symbols` 为空/未传
- **THEN** 编排层调用 Scanner `POST /api/scan-all`，透传响应回客户端

#### Scenario: SSE 流式扫描（全量）
- **WHEN** POST `/api/v1/scan/stream` 且 body 中 `symbols` 为空/未传
- **THEN** 编排层代理 Scanner `POST /api/scan-all/stream` 的 SSE 事件流到客户端

#### Scenario: SSE 流式扫描（指定标的）
- **WHEN** POST `/api/v1/scan/stream` 且 body 中 `symbols` 非空
- **THEN** 编排层调用 Scanner `POST /scan`（同步），将结果分片包装为 SSE 事件流推送

#### Scenario: SSE 代理 — 客户端断开
- **WHEN** SSE 代理过程中客户端断开连接
- **THEN** 编排层释放对 Scanner 的连接资源

#### Scenario: SSE 代理 — Scanner 异常
- **WHEN** Scanner 返回错误事件
- **THEN** 编排层转发 `event: error` 到客户端并关闭流

### Requirement: trading-engine stub

编排层 SHALL 提供 `executeOrder` 和 `getPositions` 的 mock 实现，接口签名与 proto 定义一致（snake_case → camelCase 映射）。

#### Scenario: executeOrder 返回 mock 响应
- **WHEN** POST `/api/v1/order` 且 body 合法
- **THEN** 返回 `{ orderId: string, status: 'mock_accepted', filledQuantity: '0' }`

#### Scenario: getPositions 返回空持仓
- **WHEN** GET `/api/v1/positions`
- **THEN** 返回空数组 `[]`

### Requirement: 参数校验

编排层 SHALL 在路由处理函数中对请求参数进行校验，缺失必填字段时返回 400。

#### Scenario: 扫描请求缺少 rules
- **WHEN** POST `/api/v1/scan` 且 body 缺少 `rules`
- **THEN** HTTP 400，响应中包含错误描述

### Requirement: 错误码映射

下游服务返回错误时，编排层 SHALL 将其映射为统一格式 `{ code: number, message: string }`。

#### Scenario: Scanner 返回 503
- **WHEN** Scanner 返回 HTTP 503（数据源不可用）
- **THEN** 编排层返回 `{ code: 40003, message: '下游服务不可用' }`（`ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE`）
