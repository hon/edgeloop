# AI 编排层服务器规范

## Purpose

编排层是 monorepo 的统一入口网关，对外暴露 HTTP API，对内协调 Scanner（策略扫描）和 Trading Engine（交易执行）的下游调用。

当前 Phase 2 实现为普通 Fastify 服务 + 硬编码路由。Phase 3 升级为 Strategy Runner 集成 + gRPC 传输层。

## 设计决策

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| Web 框架 | Fastify 5 | Express / Hono | 与项目现有选择一致，已有 Scanner 验证过 |
| 下游传输 | HTTP Client（Scanner）/ Stub（Engine） | gRPC（Phase 3） | 零侵入现有模块，接口契约先行 |
| 认证 | API Key（X-API-Key header） | JWT / OAuth | Phase 2 简洁方案，Phase 3 升级 |
| 遥测 | shared/telemetry 集成 | 单独配置 | 复用现有基础设施，一致性 |

## 路由

### 公开路由

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 健康检查，返回 `{ status, timestamp }` |

### 扫描路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| POST | `/api/v1/scan` | 无 | 同步扫描，symbols 非空指定标的，为空全量 |
| POST | `/api/v1/scan/stream` | 无 | SSE 流式扫描 |

### 市场数据路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| GET | `/api/v1/market/symbols` | 无 | 查询指定数据源下的可用标的列表，直接 SQL 查询 PG |

### 交易路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| POST | `/api/v1/order` | API Key | 执行交易（Phase 2.3 前返回 mock） |
| GET | `/api/v1/positions` | API Key | 查询持仓（Phase 2.3 前返回空数组） |

## Requirements

### Requirement: Fastify 服务骨架

编排层 SHALL 基于 Fastify 构建，初始化时调用 `shared/telemetry` 的 `initialize()` 和 `setupTelemetry(app)`。启动时注册健康检查端点。

#### 场景: 服务启动
- **WHEN** 编排层服务启动
- **THEN** 遥测初始化完成，Fastify 实例监听配置端口

#### 场景: 健康检查
- **WHEN** GET `/health`
- **THEN** 返回 `{ status: 'ok', timestamp: <Unix ms> }`

### Requirement: Scanner API 代理

编排层 SHALL 通过 HTTP Client 对接现有 Scanner 服务，提供统一的扫描入口。

#### 场景: 同步扫描（指定标的）
- **WHEN** POST `/api/v1/scan` 且 body 中 `symbols` 非空
- **THEN** 编排层调用 Scanner `POST /scan`，透传响应回客户端

#### 场景: 同步扫描（全量）
- **WHEN** POST `/api/v1/scan` 且 body 中 `symbols` 为空/未传
- **THEN** 编排层调用 Scanner `POST /api/scan-all`，透传响应回客户端

#### 场景: SSE 流式扫描（全量）
- **WHEN** POST `/api/v1/scan/stream` 且 body 中 `symbols` 为空/未传
- **THEN** 编排层代理 Scanner `POST /api/scan-all/stream` 的 SSE 事件流到客户端

#### 场景: SSE 流式扫描（指定标的）
- **WHEN** POST `/api/v1/scan/stream` 且 body 中 `symbols` 非空
- **THEN** 编排层调用 Scanner `POST /scan`（同步），将结果分片包装为 SSE 事件流推送

#### 场景: SSE 代理 — 客户端断开
- **WHEN** SSE 代理过程中客户端断开连接
- **THEN** 编排层释放对 Scanner 的连接资源

#### 场景: SSE 代理 — Scanner 异常
- **WHEN** Scanner 返回错误事件
- **THEN** 编排层转发 `event: error` 到客户端并关闭流

### Requirement: Trading Engine Stub

编排层 SHALL 提供 `executeOrder` 和 `getPositions` 的 mock 实现，接口签名与 proto 定义一致。

#### 场景: executeOrder 返回 mock 响应
- **WHEN** POST `/api/v1/order` 且 body 合法
- **THEN** 返回 `{ orderId: string, status: 'mock_accepted', filledQuantity: '0' }`

#### 场景: getPositions 返回空持仓
- **WHEN** GET `/api/v1/positions`
- **THEN** 返回空数组 `[]`

### Requirement: 参数校验

编排层 SHALL 在路由处理函数中对请求参数进行校验，缺失必填字段时返回 400。

#### 场景: 扫描请求缺少 rules
- **WHEN** POST `/api/v1/scan` 且 body 缺少 `rules`
- **THEN** HTTP 400，响应中包含错误描述

#### 场景: 订单请求缺少必填字段
- **WHEN** POST `/api/v1/order` 缺少 `symbol`/`side`/`type`/`quantity`
- **THEN** HTTP 400，响应中包含错误描述

### Requirement: 错误码映射

下游服务返回错误时，编排层 SHALL 将其映射为统一格式 `{ code: number, message: string }`。

#### 场景: 下游服务不可用
- **WHEN** Scanner 或 Engine 返回 503
- **THEN** 编排层返回 `{ code: 40003, message: '下游服务不可用' }`

### Requirement: 路由认证

交易相关路由 SHALL 受 API Key 认证保护。未认证请求返回 401。

#### 场景: 未携带 API Key 访问订单接口
- **WHEN** POST `/api/v1/order` 且请求头缺少 `X-API-Key`
- **THEN** HTTP 401，响应中包含认证失败错误码

#### 场景: 开发模式跳过认证
- **WHEN** 环境变量 `ORCHESTRATOR_API_KEY` 未设置
- **THEN** 所有请求免认证放行

### Requirement: DATABASE_URL 环境变量

编排层 SHALL 从环境变量 `DATABASE_URL` 读取 PostgreSQL 连接串，源码中 SHALL NOT 含默认凭据回退。

- 启动时 `DATABASE_URL` 缺失 → 初始化数据库抛错，进程启动失败（fail fast）
- admin 同步路由（`/api/v1/admin/sync/run`、`/sync/run-auto`）缺失 → HTTP 500 且 message 含 `DATABASE_URL`；`/sync/run-stream` 为 SSE，推送 `event: complete` 且 `status` 为 `error`
- 市场数据路由 500 响应 SHALL 为通用文案，不包含数据库原始错误信息

完整规范见 `openspec/specs/global--database-url-config/spec.md` 与 `openspec/specs/ai-orchestrator--server--market-symbols/spec.md`。

#### 场景: 缺少 DATABASE_URL 启动编排层
- **WHEN** 未设置 `DATABASE_URL` 启动编排层
- **THEN** 启动失败，错误信息包含 `DATABASE_URL`

#### 场景: 同步路由缺少 DATABASE_URL
- **WHEN** 未设置 `DATABASE_URL` 调用 `POST /api/v1/admin/sync/run`
- **THEN** 返回 HTTP 500，message 包含 `DATABASE_URL`，同步锁不残留

## 不做的范围

- 不实现 Strategy Runner 集成（Phase 3）
- 不实现 gRPC 传输层（Phase 3）
- 不改造 Dashboard（Phase 2.4）

## 关联文档

- [架构总览](../global/architecture-overview.md)
- [编排层基础设施设计](../../changes/ai-orchestrator-foundation/design.md)
