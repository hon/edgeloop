## Why

Grid Engine 的列定义（`ColumnSchema`）缺少列说明/提示字段。用户 hover 表头时无法获得列含义的即时帮助信息，需要跳转文档或询问他人。

同时，第一个消费者 `TradingHistoryPage` 目前绕过 `useGridEngine` 走独立模式，没有利用 grid-engine 的状态管理能力，也缺少通向真实 API 的数据加载路径。

## What Changes

1. **`ColumnSchema` 新增 `description` 可选字段** — 列说明文本
2. **`TanStackAdapter` 表头渲染 tooltip** — 当 `description` 存在时，在列标题旁渲染提示图标 + tooltip
3. **`TradingHistoryPage` 改用 `useGridEngine` 完整通路** — schema + dataFetcher + 状态管理
4. **`TradingLedgerPage` 同步** — 列定义补充 `description`

## Capabilities

### New Capabilities
- `shared--grid-engine--column-description`: ColumnSchema 的 description 字段定义、tooltip 渲染、与现有渲染体系的集成

### Modified Capabilities
- 无（`ColumnSchema` 新增可选字段，向后兼容，不修改现有行为）

## Impact

| 影响范围 | 说明 |
|----------|------|
| `src/shared/grid-engine/src/types.ts` | `ColumnSchema` 加 `description?: string` |
| `src/shared/grid-engine/src/adapter/TanStackAdapter.ts` | 表头渲染 `<span title="">` 或 tooltip 组件 |
| `src/apps/crypto/web/src/pages/trading-history/TradingHistoryPage.tsx` | 改用 `useGridEngine`，列加 description |
| `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx` | 列同步加 description |
| `openspec/specs/global/grid-engine-architecture.md` | 架构文档同步更新 ColumnSchema 定义 |
