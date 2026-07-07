## Why

`strategies` 作为一个 139 行 CRUD wrapper 独立占用一个 Fastify 进程（端口、部署、生命周期），违反了项目新确立的服务粒度规则——不是每个功能都需要独立进程。将轻薄服务合并到 `trading/` 聚合服务中，降低运维成本，为后续 `trade-journal`、`premarket-scoring` 等轻量功能提供统一的归属地。

## What Changes

- 新建 `src/services/trading/` 聚合服务（Fastify 入口 + 路由模块目录）
- 将 `strategies` 的 CRUD 路由迁移为 `trading/server/strategies.ts` 模块
- 移除 `src/services/strategies/` 独立进程（packages/tsconfig/tsup 配置）
- 更新 `architecture-overview.md` 目录树标记 strategies 状态为已迁移

## Capabilities

### New Capabilities
- `services--trading--aggregate`: trading 聚合服务，容纳策略 CRUD、交易日志、盘前评分等轻量后端路由模块

### Modified Capabilities
- `services--strategies--crud`: 策略 CRUD 能力不变，但部署形态从独立进程变为 `trading/` 服务的路由模块

## Impact

- 受影响代码：`src/services/strategies/`（迁移至 `src/services/trading/`）
- 无外部 consumer 引用，`pnpm-workspace.yaml` 的 `src/services/*` glob 自动覆盖
- 环境变量 `STRATEGIES_PORT` → `TRADING_PORT`，默认端口 3003 不变
