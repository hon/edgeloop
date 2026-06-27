## Why

edgeloop 已通过 `services/scanner/` 和 `config/markets.json` 规划了多市场架构，但当前仅有 crypto 市场的前端应用（`apps/crypto/web/`）。A 股市场的数据同步（TickFlow、通达信）和数据查询（`kline_a` 表）已就绪，需要对应的前端 Scanner 应用让用户对 A 股市场执行技术指标扫描。

## What Changes

- 新增 `src/apps/a-shares/web/` — A 股市场 Scanner 前端应用（`@hon/edgeloop/a-shares-ui`），复刻 crypto scanner 的界面与功能结构
- 市场专有差异：默认数据源 `tickflow`、A 股 K 线周期（5m/15m/30m/1h/1D）、A 股中文显示文本
- `pnpm-workspace.yaml` 新增 `src/apps/a-shares/web` 精确路径（apps 层使用显式路径注册模式）

## Capabilities

### New Capabilities

- `apps--a-shares--scanner-ui`: A 股市场 Scanner 前端应用。基于 React 19 + Vite 的 SPA，复用 `services/scanner/` 和 `shared/ui/`，提供 A 股市场的技术指标扫描界面。默认数据源 tickflow，默认周期 1D。

### Modified Capabilities

<!-- 无现有 spec 变更 — 这是新增市场应用 -->

## Impact

- 受影响包：新增 `@hon/edgeloop/a-shares-ui`（`src/apps/a-shares/web/`）
- 无破坏性变更：crypto scanner 不受影响
- 后端：复用现有 `services/scanner/`（端口 3000），不新增后端服务
- 共享层：复用 `@hon/edgeloop/shared-ui` 组件库
