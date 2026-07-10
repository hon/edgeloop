## 1. 项目脚手架

- [x] 1.1 创建 `src/services/live-trading/` 目录和 package.json（含 @grpc/grpc-js、@grpc/proto-loader 依赖）
- [x] 1.2 创建 tsconfig.json、tsup.config.ts（CJS+ESM 双格式构建）
- [x] 1.3 更新 `pnpm-lock.yaml`（pnpm install）

## 2. 类型定义

- [x] 2.1 实现 `server/types.ts`：6 个枚举（OrderSide/OrderType/OrderStatus/MarketType）+ 11 个接口（请求/响应消息），对齐 proto 定义

## 3. gRPC 客户端

- [x] 3.1 实现 `server/engine-client.ts`：`TradingEngineClient` 类，5 个 RPC 方法
- [x] 3.2 gRPC 超时控制（10s 突变/30s 查询）+ trace context 注入（复用 telemetry 拦截器）
- [x] 3.3 proto 字段命名转换（TS camelCase ↔ proto snake_case）

## 4. 业务编排层

- [x] 4.1 实现 `server/live-trading-service.ts`：`LiveTradingService` 类，含市场校验 + 大额确认 + gRPC 委托
- [x] 4.2 A 股交易时段检查（9:30-11:30, 13:00-15:00 CST）

## 5. Fastify 路由

- [x] 5.1 实现 `server/live-trading-routes.ts`：6 个 REST 端点（health/execute/cancel/order/positions/account）
- [x] 5.2 实现 `server/index.ts`：Fastify 入口 + telemetry + 优雅关闭

## 6. Proto 对齐

- [x] 6.1 更新 `src/shared/proto/engine.proto`，与 `trading-engine/core/proto/trading-engine.proto` 完全对齐

## 7. PM2 配置

- [x] 7.1 在 `ecosystem.config.js` 中新增 live-trading 进程条目（port 3010）

## 8. 单元测试（TDD）

- [x] 8.1 编写 `TradingEngineClient` 单元测试（toSnake/fromSnake 纯函数，8 tests）
- [x] 8.2 编写 `LiveTradingService` 单元测试（市场校验 + execute/撤单/查单/持仓/账户）
- [x] 8.3 编写 `LiveTradingRoutes` 集成测试（6 个 HTTP 端点）
- [x] 8.4 运行全部测试，确保通过（✅ 25/25）

## 9. 审查与归档

- [x] 9.1 架构守护（arch-guardian）— 依赖边界 + 文档同步 ✅
- [x] 9.2 安全扫描（security-scanner）— 6 类安全风险 ✅
- [x] 9.3 代码审查（code-reviewer）— 7 维审查 ✅（🟢 通过）
- [x] 9.4 文档同步（knowledge-curator）— README + 架构总览 + 索引 ✅
- [ ] 9.5 合并到 main + 归档变更
