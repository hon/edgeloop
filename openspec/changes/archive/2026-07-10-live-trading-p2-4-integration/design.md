## Context

`trading-engine/core`（Rust）已完成 Phase 2.3b-f，包含完整的订单状态机、PaperBroker、风控链、PG 持久化和 gRPC Server（port 50051）。`broker-gateway-architecture.md` §5 定义了第三层（TS 编排层）的接口设计，但具体实现中的 gRPC 客户端技术选型、proto 加载策略、Fastify 路由结构、错误处理模式需要落地决策。

## Goals / Non-Goals

**Goals:**
- 在 `services/` 共享服务层新增 `live-trading/` Fastify 服务
- 实现 `TradingEngineClient` gRPC 客户端（5 RPC 全覆盖）
- 实现 `LiveTradingService` 编排层（市场校验 + 大额确认 + gRPC 委托）
- 建立 gRPC trace context 跨进程传递（复用了 `@hon/edgeloop/telemetry` 的 `createGrpcClientInterceptor`）
- 更新 `shared/proto/engine.proto` 与真实 proto 对齐

**Non-Goals:**
- 实盘 Broker Adapter（OkxBroker 等）— Phase 3
- 仓位资金管理（跨交易所聚合）— Phase 2.5+
- 人机环真实推送（当前仅 warn 日志）
- buf/ts-proto 自动代码生成 — Phase 3+

## Decisions

### 1. gRPC 客户端：protoLoader 动态加载 + typed wrapper

| 选项 | 评估 |
|------|------|
| buf + ts-proto 代码生成 | 需要安装 buf CLI + protoc 插件，Phase 3 启用的基础设施 |
| **protoLoader + typed wrapper** | ✅ 选择。proto 小（~150 行），运行时加载，手动类型层做安全包装。无额外构建步骤 |
| 完全手写 REST | ❌ 与 Rust gRPC Server 不匹配 |

**Rationale**: proto 仅 5 个 RPC + 11 个消息，手写类型层比搭建 buf 流水线更快。
ponytail: 当 proto 超过 500 行时切换为 ts-proto 自动生成。

### 2. Proto 对齐策略：共享 proto 做镜像

`src/shared/proto/engine.proto` 不再维护独立 stub，而是镜像 `trading-engine/core/proto/trading-engine.proto`。
两个文件保持同步，TS gRPC 客户端引用 Rust 侧的原始 proto 路径。

**Rationale**: 避免双源不一致。TS 客户端通过 `@grpc/proto-loader` 直接加载 Rust 侧的 proto 文件。

### 3. 认证策略：不直接在 live-trading 加认证

live-trading 是无状态 REST → gRPC 代理，认证由上游 `ai-orchestrator` 处理（JWT + RBAC）。
与其他 `services/`（trading、scanner）保持一致。

**Risk**: 若 live-trading 端口被外网直接访问，缺少认证。
**Mitigation**: 生产环境通过 K8s 网络策略或反向代理限制访问来源。

### 4. 错误处理：超时 + 结构化错误转换

gRPC 调用使用 `withTimeout` 包装器，下单默认 10s 超时，查询 30s。
gRPC 错误统一转换为 `Error` 并附带错误码：
- `gRPC error: <details> (code=<code>)`
- `gRPC deadline exceeded (<timeout>ms)`

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| proto 不同步：共享 proto 与 Rust proto 不一致 | shared/proto/engine.proto 是 trading-engine.proto 的镜像，两文件紧耦合 |
| CJS `import.meta.url` 在 tsup 双格式构建中不可用 | `getDirname()` 函数做 CJS/ESM 兼容检查 |
| gRPC 连接无 TLS（Phase 2 内网通信） | Phase 3 生产环境启用 mTLS 或 K8s sidecar 加密 |
| protoLoader 动态客户端无类型安全 | typed wrapper 类提供全类型化 API，内部做 `any` 转换 |
