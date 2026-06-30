## Context

crypto 应用（`src/apps/crypto/web/`）是一个 React 19 + Vite + Tailwind CSS v4 SPA，使用 `react-router-dom` 管理路由。现有 HomePage 和 ScannerPage 两个页面，布局基于 DESIGN.md 规范：暗色主题、紫色品牌色（#7c5cff）、4px 间距网格、等宽字体对齐数值。

当前没有交易记录相关功能。需要新增三个页面，构建"记录 → 统计 → 复盘"的闭环。页面的数据为静态 mock 数据，表格部分使用 `@hon/edgeloop/grid-engine` 的 `TableView` 和 `ColumnSchema`。

### 约束

- 遵循 `DESIGN.md` 的设计规范（色板、排版、间距、圆角、阴影）
- 使用 Tailwind CSS v4 编写样式（`@apply` 或 `className`）
- 路由基于 `react-router-dom`，现有 `RoutesConfig.tsx` 模式
- grid-engine 的 `ColumnSchema` + `TableView` 用于表格（ledger 和 list 页面）
- 静态 mock 数据先行，存放在 `src/apps/crypto/web/src/data/` 下

## Goals / Non-Goals

**Goals:**
- 三个可访问的页面（统计看板、交易台账、历史交易记录）
- 统计看板显示：6 个指标卡（今日盈亏、成交笔数、胜率、平均持仓、盈亏比、今日亏损笔）、交易员信息栏、盈亏走势图（7d/30d/90d/1y tab）、品种分布饼图、持仓盈亏 TOP
- 交易台账：每个月一个 Grid，使用 grid-engine 的 TableView 展示当月交易记录，末尾行支持新增，底部「增加记录」按钮
- 历史交易记录：展示所有历史交易，带搜索、方向过滤、分页
- 所有数值列使用等宽字体右对齐，符合 DESIGN.md
- mock 数据结构统一，与参考 HTML 对齐

**Non-Goals:**
- 不接入真实 API（先用 mock 数据）
- 不做持久化存储（数据在内存中，刷新丢失）
- 不涉及交易下单功能（`/trades` 留给未来）
- 不涉及批量导入/导出
- 不实现用户认证/多用户

## Decisions

### 1. 路由结构

| 路径 | 组件 | 说明 |
|------|------|------|
| `/trading-journal` | `TradingJournalPage` | 统计看板首页，默认跳转/重定向入口 |
| `/trading-journal/ledger` | `TradingLedgerPage` | 交易台账（当月明细 Grid） |
| `/trading-journal/list` | `TradingHistoryPage` | 历史交易记录表格 |

HomePage 新增导航卡片指向 `/trading-journal`，RoutesConfig 注册新路由。

### 2. 组件拆分

```
src/apps/crypto/web/src/pages/
├── TradingJournalPage.tsx      — 统计看板页面
├── TradingLedgerPage.tsx       — 交易台账页面
├── TradingHistoryPage.tsx      — 历史交易记录页面
├── trading-journal/            — 看板子组件
│   ├── TraderProfile.tsx       — 交易员信息栏
│   ├── MetricCard.tsx          — 通用指标卡
│   ├── PnLChart.tsx            — 盈亏走势图（Chart.js）
│   ├── DistributionChart.tsx   — 品种分布饼图
│   └── TopHoldings.tsx         — 持仓盈亏 TOP
├── trading-ledger/             — 台账子组件
│   └── LedgerToolbar.tsx       — 台账工具栏（月份选择）
└── trading-history/            — 历史记录子组件
    └── HistoryToolbar.tsx      — 历史记录工具栏（搜索、过滤）
```

### 3. 图表库选择

**决策**：使用 Chart.js 绘制图表（与参考 HTML 相同），通过 `react-chartjs-2` 集成。

理由：
- 参考 HTML 使用 Chart.js，可以复现相同样式
- 图表功能简单（折线图、饼图），无需求助于 D3 或 Recharts
- `react-chartjs-2` 提供 React 友好封装

### 4. Grid Engine 使用方式

**交易台账（ledger）**：使用 `TableView` 组件 + `ColumnSchema` 声明列，启用 `editable` 列支持末尾行直接录入，底部「增加记录」按钮调用 `addRow`。

**历史记录（list）**：仅使用 `TableView` 的纯展示模式（不传 engine），配合搜索和筛选。

### 5. Mock 数据层

```
src/apps/crypto/web/src/data/
├── trades.ts              — 交易记录 mock 数据（tradeData）
├── types.ts               — 交易记录类型定义（TradeRecord, TradeStat）
└── stats.ts               — 统计指标 mock 数据
```

`TradeRecord` 类型字段：`time, symbol, name, side, price, qty, amount, fee, pnl, status`

### 6. 样式方案

- 页面级别使用 `@apply` 或 Tailwind 类 + CSS Modules 风格（延续现有 `App.css` 模式）
- 统计看板布局使用 Tailwind Grid，指标卡使用统一的 `MetricCard` 组件
- 颜色变量从 `tokens.css` 获取，不硬编码色值

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| chart.js 包大小影响构建体积 | 只在统计看板页面 lazy import，不全局引入 |
| mock 数据与真实 API 数据格式不一致 | 定义 `TradeRecord` 类型作为契约，API 对接时只需替换 data layer |
| 台账 grid 末尾行新增与 grid-engine 内联编辑模式有冲突 | 使用「增加记录」按钮触发 `addRow` 添加空行，不依赖末尾行自动检测 |
| 图表在暗色模式下颜色对比度 | 使用 DESIGN.md 定义的色板（绿/蓝/紫/琥珀）确保可读性 |
