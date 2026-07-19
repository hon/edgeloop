## 1. 改写 SummaryListPage 渲染层

- [x] 1.1 引入 `TableView`、`registerColumnType`、`isColumnTypeRegistered`、`ColumnSchema`、`CellRenderer` 自 `@hon/edgeloop/grid-engine`；引入 `fetchRoundTrips`、`RoundTrip` 类型自 `./summary-api`
- [x] 1.2 在 `useEffect` 中并行拉取 `fetchSummaries()`、`fetchTemplates()`、`fetchRoundTrips().catch(()=>[])`，构建 `roundTripMap: Map<id, {symbol, side, net_pnl}>`
- [x] 1.3 用 `isColumnTypeRegistered('summary-list-actions')` 守卫注册独立自定义列类型 `summary-list-actions`（不复用 templates 页的 `summary-actions`，避免跨页 renderer 语义冲突），renderer 渲染「查看」(`/summary/:id`) + 「编辑」(`/summary/:id/edit`) 链接
- [x] 1.4 构造 `enrichedSummaries`：`{ ...s, symbol, template_name, created_at_display }`，列定义 `columns: ColumnSchema[]` = symbol(text) / 模板名(text) / 提交时间(datetime) / 操作(summary-list-actions)
- [x] 1.5 将卡片 `grid` 渲染替换为 `<TableView rows={enrichedSummaries} columns={columns} className="w-full" />`，保留写总结 CTA、空态引导、loading/error 态

## 2. 测试钉死

- [x] 2.1 在 `SummaryListPage.test.tsx` 新增断言：表格含列头「RoundTrip symbol」「模板名」「提交时间」「操作」
- [x] 2.2 断言每行「查看」链接 href = `/summary/:id`、「编辑」链接 href = `/summary/:id/edit`（非 `?summaryId=`）

## 3. 验证

- [x] 3.1 跑 `crypto-ui` 全量测试（vitest），确认 132+ 用例通过、无回归
- [x] 3.2 `tsc --noEmit` 确认 `SummaryListPage` 无类型错误
