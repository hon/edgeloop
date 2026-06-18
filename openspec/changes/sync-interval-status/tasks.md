## 1. 后端 — 聚合函数扩展

- [x] 1.1 修改 `aggregateIntervalStatus`，增加 `estimatedMissingBars` 计算
- [x] 1.2 修改 `aggregateExchangeStatus`，增加 `intervals`（复用 `aggregateIntervalStatus`）和 `configuredIntervals`（从 config 读取）字段
- [ ] 1.3 验证：启动 admin server，调用 `GET /sync/status` 确认新字段存在且值正确

## 2. 前端 — 类型定义更新

- [x] 2.1 在 `src/apps/admin/web/src/types.ts` 中扩展 `ExchangeSyncSummary`（增加 `intervals: IntervalSyncStatus[]`、`configuredIntervals: string[]`）
- [x] 2.2 在 `src/apps/admin/web/src/types.ts` 中扩展 `IntervalSyncStatus`（增加 `estimatedMissingBars: number`）

## 3. 前端 — Overview 页面改造

- [x] 3.1 在 `SyncOverview.tsx` 中实现 `intervalToMs` 和 `sortIntervals` 工具函数，按时间从低到高排序
- [x] 3.2 在 `SyncOverview.tsx` 中实现周期标签条渲染逻辑：区分已同步（蓝色可点击）与未同步（灰色禁用），排序展示
- [x] 3.3 增加 `selectedInterval` state，实现点击切换聚合/单周期视图
- [x] 3.4 将"周期"{intervalCount}替换为"已同步"周期标签条 + "未同步"周期标签条
- [x] 3.5 聚合视图：标的、行数、最近同步（聚合数据）；隐藏"待同步"
- [x] 3.6 单周期视图：标的、待同步（`≈` + estimatedMissingBars）、行数、最近同步（该周期数据）
- [ ] 3.7 验证：启动 dev server，确认 overview 页周期标签渲染、点击切换、数据正确

## 4. 前端 — Sync 详情页新增预览面板

- [x] 4.1 在 `ExchangeDetail.tsx` 中新增 `previewData` state（`IntervalSyncStatus | null`）
- [x] 4.2 增加 `useEffect`：监听 `selectedExchange` + `selectedIntervals`，自动调用 `fetchExchangeStatus` 拉取并匹配
- [x] 4.3 在「同步配置」面板与「同步日志」面板之间渲染「同步状态」预览面板
- [x] 4.4 预览面板展示：标的、待同步（`≈` + estimatedMissingBars）、行数、最近同步
- [x] 4.5 边界处理：未选数据源/周期时隐藏预览；周期无数据时显示"该周期尚未同步"
- [ ] 4.6 验证：确认选择条件后预览面板出现、切换数据源时刷新、无数据时文案正确

## 5. Mock 与测试

- [x] 5.1 更新 `src/apps/admin/web/src/test/mocks/handlers.ts`：`GET /sync/status` mock 返回新字段
- [ ] 5.2 更新 `SyncOverview` 相关测试用例（如存在），确保新行为的测试覆盖
- [x] 5.3 运行 `pnpm test` 确保所有已有测试通过

## 6. 最终验证

- [ ] 6.1 完整回归：overview 页聚合/单周期切换、sync 详情页预览面板、快速同步面板、同步日志、同步配置均正常工作
- [ ] 6.2 可选：`openspec status --change "sync-interval-status"` 确认所有 artifacts 完成
