## 1. Mock Data & Types

- [x] 1.1 创建 `src/apps/crypto/web/src/data/types.ts` — 定义 `TradeRecord` 接口（time, symbol, name, side, price, qty, amount, fee, pnl, status）和 `TradeStat` 聚合统计类型
- [x] 1.2 创建 `src/apps/crypto/web/src/data/trades.ts` — 15~20 条 mock 交易记录数据（覆盖不同品种、方向、状态）
- [x] 1.3 创建 `src/apps/crypto/web/src/data/stats.ts` — 统计看板所需的聚合 mock 数据（指标卡数值、图表数据、品种分布、持仓 TOP）

## 2. Routing & Navigation

- [x] 2.1 更新 `RoutesConfig.tsx` — 注册三个新路由：`/trading-journal`、`/trading-journal/ledger`、`/trading-journal/list`
- [x] 2.2 更新 `HomePage.tsx` — 新增指向 `/trading-journal` 的导航卡片

## 3. Trading Journal Dashboard（统计看板）

- [x] 3.1 安装 chart.js 和 react-chartjs-2 依赖 + grid-engine 依赖
- [x] 3.2 创建 `MetricCard.tsx` — 通用指标卡组件（标签、数值、变化趋势、图标、颜色变体）
- [x] 3.3 创建 `TraderProfile.tsx` — 交易员信息栏组件（头像、名称、ID、策略、入驻日期 + 四个关键数值）
- [x] 3.4 创建 `PnLChart.tsx` — 盈亏走势图组件（Chart.js 折线图，支持 7d/30d/90d/1y 周期切换）
- [x] 3.5 创建 `DistributionChart.tsx` — 品种分布饼图组件（Chart.js 环形饼图 + 图例列表）
- [x] 3.6 创建 `TopHoldings.tsx` — 持仓盈亏 TOP5 排行组件
- [x] 3.7 创建 `TradingJournalPage.tsx` — 统计看板主页面，组合上述子组件，遵循 DESIGN.md 布局

## 4. Trading Ledger（交易台账）

- [x] 4.1 创建 `LedgerToolbar.tsx` — 台账工具栏组件（月份切换按钮 + 当前月份显示）[内嵌在页面中]
- [x] 4.2 创建 `TradingLedgerPage.tsx` — 交易台账页面，使用 grid-engine 的 `TableView` + 月份筛选 + 「增加记录」按钮

## 5. Trading History（历史交易记录）

- [x] 5.1 创建 `HistoryToolbar.tsx` — 历史记录工具栏（搜索框 + 方向筛选按钮组）[内嵌在页面中]
- [x] 5.2 创建 `TradingHistoryPage.tsx` — 历史记录页面，使用 `TableView` 纯展示模式 + 搜索/筛选 + 分页

## 6. Verification

- [x] 6.1 运行 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 验证类型通过（仅 crypto-ui 自身代码无错误，grid-engine/shared-ui 既有错误非本次引入）
- [x] 6.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui build` 验证构建通过（vite build 成功）
- [x] 6.3 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 确认现有测试不中断（39 passed, 4 suites）
