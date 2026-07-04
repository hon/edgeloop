## Context

交易台账的列编辑器使用通用文本输入框 `<input type="text" />`，不符合交易场景的实际交互需求：

- **方向列**：文本输入导致用户需要手动键入，效率低且容易拼错。实际需求是二选一切换（多/空）
- **交易时间列**：当前只显示单时间（开仓时间），实际交易记录需要同时记录开仓和平仓时间区间

两个列的渲染器和编辑器都需要升级，同时 TradeRecord 数据模型需要扩展。

## Goals / Non-Goals

**Goals:**
- 方向列编辑器使用 ToggleGroup 实现「多/空」二选一，底层类型改为 `'long' | 'short'`
- 交易时间列渲染器显示开仓↔平仓时间区间。未平仓仅显示开仓时间
- 交易时间列编辑器支持选择时间区间（Popover + Calendar range + time inputs）
- TradeRecord 新增 `exitDate`/`exitTime` 可选字段
- TradingHistoryPage 的方向筛选同步适配

**Non-Goals:**
- 不改动其他列（价格、数量、成交额等编辑器保持现有文本输入）
- 不改动 TradingJournalPage（统计看板）的展示逻辑
- 不引入新的外部依赖（所有 shadcn/ui 组件已存在于 `@hon/edgeloop/shared-ui`）

## Decisions

### 1. 数据结构：C 变体（全字符串）

TradeRecord 使用字符串字段存储平仓时间，与开仓时间字段保持一致的格式：

```typescript
interface TradeRecord {
  // 开仓（现有）
  date: string        // YYYY-MM-DD
  time: string        // HH:mm:ss
  // 平仓（新增，可选）
  exitDate?: string   // YYYY-MM-DD，closed/partial 时存在
  exitTime?: string   // HH:mm:ss，closed/partial 时存在
  // 方向改为多/空
  side: 'long' | 'short'
  // ...其余字段不变
}
```

**选字符串而非时间戳的理由：** 与现有 `date`/`time` 字段一致，renderer/editor 可复用相同格式化逻辑，兼容 `[key: string]: unknown` 约束。

### 2. 方向列编辑器：ToggleGroup

使用 shadcn/ui `ToggleGroup`（`type="single"`），两个选项并排显示。

- 理由：shadcn 官方文档推荐「option sets (2–7 choices)」使用 ToggleGroup；点击即选，无需展开下拉；扫一眼就知道当前值
- 当前单元格的值在 ToggleGroup 中高亮，点击另一项立即切换

### 3. 交易时间列编辑器：Popover + Calendar(range) + time inputs

复合编辑面板，在 Popover 内放置：
- Calendar（`mode="range"`）：选择开仓日期和平仓日期
- 两个 `<input type="time">`：分别用于开仓时间和平仓时间
- 「确定」按钮：关闭 Popover 并写入数据

**相比拆分为两列的优势：** 保持列定义简洁，编辑时在一个面板内完成起止时间选择，视觉上不增加列数。

### 4. 交易时间列渲染器

格式化规则：

```
开仓时间 ↔ 平仓时间        // 已平仓
2026/7/4  09:30 ↔ 15:00    // 同日
2026/7/4  09:30 ↔ 7/7 10:15  // 跨日
2026/7/4  09:30 ↔ —        // 未平仓
```

使用 `↔` 双向箭头分隔（用户指定的样式）。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| TradeSide 从 buy/sell 改为 long/short 是数据类型变更，影响历史交易页面的筛选 | 同步更新 TradingHistoryPage 的 filter 按钮文案和类型 |
| mock 数据需要更新 exitDate/exitTime | 同步更新 mockTradeData |
| Calendar range 组件在狭小的 table cell Popover 内可能显示不全 | 设置 PopoverContent 宽度为 auto，根据内容自适应 |
