## Why

edgeloop 需要支持多个交易市场（数字货币、A 股、外汇等），每个市场都需要 Scanner、盘前检查等后端服务。当前 Scanner 放在 `apps/scanner/server/` 下，语义上它是后端服务而非用户应用，且未来 A 股、外汇的 Dashboard UI 需要共用同一个 Scanner 后端。引入 `services/` 共享服务层可以消除 apps 层内部的服务间调用、为多市场复用提供清晰的架构位置。

## What Changes

- **BREAKING**：`@hon/edgeloop/scanner` 包从 `src/apps/scanner/` 迁移至 `src/services/scanner/`，包名变更为 `@hon/edgeloop/service-scanner`。旧包名保留过渡别名
- 新增 `src/services/` 顶层目录，容纳市场无关的共享后端服务
- 新增 `config/markets.json` 配置驱动的市场模型，定义各市场的数据源、服务启停、默认参数
- `pnpm-workspace.yaml` 新增 `src/services/*` 通配符
- `architecture-overview.md` 升级至 v8，新增 services/ 层和配置驱动市场模型
- `multi-market-service-architecture.md` 标注废弃（内容已合入 architecture-overview.md）

## Capabilities

### New Capabilities

- `services--scanner--migration`：Scanner 后端从 apps 层迁移至 services 层——目录重组、包名变更、引用更新、测试验证，功能不变

### Modified Capabilities

- `apps--scanner`：Scanner 后端代码移除，目录仅保留过渡别名包（`package.json` 指向新包），API 契约不变

## Impact

- 受影响包：`@hon/edgeloop/scanner`（→ `@hon/edgeloop/service-scanner`）、`@hon/edgeloop/orchestrator`（导入路径变更）、`@hon/edgeloop/admin`（导入路径变更）
- 受影响配置：`pnpm-workspace.yaml`、`tsconfig.json` paths、Dockerfile / docker-compose
- 受影响文档：`apps--scanner/spec.md`（目录路径更新）、Scanner README.md
- 不受影响：Scanner 的 HTTP API 契约、`strategy-runner` 接口、`orchestrator` 路由逻辑
