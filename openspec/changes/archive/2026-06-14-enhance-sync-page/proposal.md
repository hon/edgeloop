## Why

当前 Admin 后台"同步详情"页面（`ExchangeDetail.tsx`）功能简陋，仅有一个数据源下拉和全量回填 checkbox，缺少用户所需的同步操作完整交互流程。本次改造使同步页面具备完整的表单配置（数据源、同步模式、数据种类、时间周期）和实时日志流式输出能力，提升同步操作的可控性和透明度。

## What Changes

- **"同步详情"页面 UI 重构**：将现有表单替换为结构化的同步配置面板，包含数据源、同步模式、数据种类、时间周期四个下拉菜单，以及"开始同步"按钮
- **实时日志流式输出**：新增 SSE (Server-Sent Events) 后端端点，在同步执行过程中逐行推送日志；前端以终端风格实时展示，模拟 `tail -f` 效果
- **同步完成提示**：日志流结束后显示同步完成状态（成功/失败、插入行数、耗时）
- **时间周期动态加载**：根据选中的数据源，从配置文件中动态获取该数据源支持的时间周期列表

## Capabilities

### New Capabilities
- `apps--admin--sync-page-ui`: 同步操作面板 UI，包含数据源选择、同步模式选择、数据种类选择、时间周期选择、开始同步按钮的完整表单交互
- `apps--admin--sync-streaming-log`: 实时日志流式输出能力，后端 SSE 端点 + 前端终端风格日志展示区块
- `data-storage--sync-engine--sse-sync-run`: 后端同步引擎的 SSE 流式执行端点，在同步执行过程中实时推送日志行

### Modified Capabilities

无。本次修改不涉及现有 spec 级别的行为变化。

## Impact

### 前端
- `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx` — 核心改造：重构为完整的同步操作面板 + 日志展示区块
- `src/apps/admin/web/src/api/sync.ts` — 新增 SSE 调用函数（`runSyncStream`）
- `src/apps/admin/web/src/types.ts` — 新增同步表单类型（`RunSyncStreamRequest`）和 SSE 事件类型

### 后端
- `src/ai-orchestrator/server/src/routes/admin.ts` — 新增 `GET /api/v1/admin/sync/run-stream` SSE 端点
- `src/data-storage/sync-engine/src/sync-manager.ts` — 如有需要，暴露日志回调解耦接口以便 SSE 端点捕获日志输出
