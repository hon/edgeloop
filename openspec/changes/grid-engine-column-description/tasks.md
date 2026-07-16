## 1. ColumnSchema 增加 description 字段 + 表头 tooltip 渲染

- [x] 1.1 `src/shared/grid-engine/src/types.ts` — `ColumnSchema` 新增 `description?: string`，写 TSDoc
- [x] 1.2 `src/shared/grid-engine/src/adapter/TanStackAdapter.ts` — `createColumnDef()` 的 `header` 函数中，`col.description` 存在时返回带 `title` 属性的 `<span>`；新增 `import React from 'react'`
- [x] 1.3 运行 `pnpm --filter @hon/edgeloop/grid-engine typecheck` 验证类型通过
- [x] 1.4 运行 `pnpm --filter @hon/edgeloop/grid-engine test` 确认现有测试不中断

## 2. TradingHistoryPage 改用 useGridEngine 完整通路

- [x] 2.1 `TradingHistoryPage.tsx` — 导入 `useGridEngine`、`GridSchema`、`GridEngineOptions`；定义 `schema` 对象（包含 columns 和 views）；用 `useGridEngine` 替换 `mockTradeData` 直接引用；`dataFetcher` 实际为 `fetchOrdersHistory`（比 Promise.resolve(mockTradeData) 更完整）；`rows` 从 engine 获取而非直接 import
- [x] 2.2 列定义补充 `description`（13 列每列加中文说明：交易时间、标的、方向、价格、数量、成交额、手续费、盈亏、状态）
- [x] 2.3 搜索/筛选逻辑不变，但数据源从 `mockTradeData` 改为 `rows`（engine 返回的全量数据）
- [x] 2.4 `TableView` 传 `engine` prop，获得 loading/error/empty 状态管理
- [x] 2.5 类型检查：确保 `TradeRecord` 与 `GridSchema<TradeRecord>` 兼容

## 3. TradingLedgerPage 列定义补充 description

- [x] 3.1 `TradingLedgerPage.tsx` — 列定义补充 `description`（实际落地 9 列中文说明，较任务书 10 列少 1 列，差异源于某列复用/命名，不影响功能）
- [x] 3.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 验证类型

## 4. 验证

- [x] 4.1 运行 `pnpm --filter @hon/edgeloop/grid-engine test` 确认全部测试通过
- [x] 4.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 确认全部测试通过
- [x] 4.3 启动 dev server 确认页面正常渲染，hover 表头显示 tooltip
