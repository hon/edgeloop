## Why

Phase 2.3 已完成 Rust trading-engine 核心（订单状态机、PaperBroker、风控链、PG 持久化、gRPC Server），但缺少 TypeScript 侧的编排层来连接策略信号与 Rust 引擎。Phase 2.4 填补这个缺口，实现端到端 TS → gRPC → Rust 全链路。

## What Changes

- **新增** `src/services/live-trading/` — Fastify 独立服务，作为交易编排入口
- **新增** `TradingEngineClient` — gRPC 客户端封装（protoLoader + typed wrapper + trace 注入 + 超时控制）
- **新增** `LiveTradingService` — 业务编排层（市场校验 + 风控叠加 + 大额确认）
- **新增** REST API 路由（6 个终点：health/execute/cancel/order/positions/account）
- **更新** `src/shared/proto/engine.proto` — 与真实 `trading-engine.proto` 完全对齐
- **更新** `ecosystem.config.js` — 新增 live-trading PM2 进程配置

## Capabilities

### New Capabilities

- `live-trading-service`: TS 交易编排服务，提供 REST API 代理到 gRPC trading-engine（下单、撤单、查单、持仓、账户查询），含市场特有业务校验

### Modified Capabilities

- `shared--proto`: engine.proto 从 Phase 2 stub 升级为完整 `trading-engine.proto` 镜像（5 RPC + 6 枚举 + 11 消息）

## Impact

- 新增 `src/services/live-trading/` 目录（8 个源文件 + 构建配置 + README）
- 修改 `src/shared/proto/engine.proto`（完全重写，与 Rust proto 对齐）
- 修改 `ecosystem.config.js`（新增 live-trading 进程）
- 新增依赖 `@grpc/grpc-js`、`@grpc/proto-loader`（workspace 包级）
- 无影响：`src/trading-engine/core/` 无需修改，`src/services/` 其它服务不受影响
