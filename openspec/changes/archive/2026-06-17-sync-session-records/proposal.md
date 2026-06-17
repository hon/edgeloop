## Why

当前同步的暂停/续传机制存在逻辑缺陷：无论用户在页面上如何修改数据源、同步模式、数据种类、时间周期这四个条件，前端始终显示"继续同步"。例如，用户暂停了 OKX-full-kline-1h 同步后切换到 TICKFLOW-incremental-1D，按钮仍然显示"继续同步"——这不符合逻辑：条件已改变，应视为新同步任务。需要将同步会话记录持久化到磁盘，并根据当前用户选择的条件智能匹配，动态判定"继续同步"还是"开始同步"。

## What Changes

- **新增 `sync.records.json` 持久化文件**，存储所有同步会话的元数据（参数、状态、进度），支持跨服务器重启留存
- **新增 `GET /api/v1/admin/sync/records` 端点**，前端挂载时获取所有记录用于本地匹配
- **前端对接**：`ExchangeDetail.tsx` 替换当前的挂载单次检测为实时表单匹配（选择条件后立即显示对应按钮文案），使用前端本地 deepEqual 比较（无需每次表单变化请求后端）
- **`SyncSessionParams` 扩展**：新增 `dataType` 字段，请求/响应类型同步更新
- **Upsert 覆写策略**：相同 params 的新同步覆盖旧记录（方案 B），`userId` 字段预留（`null` 表示单用户模式）
- 暂停、刷新/关闭后的自动暂停行为（Plan C linger）**保持现有实现不变**

## Capabilities

### New Capabilities

- `apps--admin--sync-session-records`: 同步会话记录持久化与智能匹配。将同步会话记录写入 `sync.records.json` 文件，前端根据用户当前选择的四个条件（数据源、同步模式、数据种类、时间周期）与记录进行 deepEqual 匹配，动态判定按钮应为"继续同步"还是"开始同步"

### Modified Capabilities

- `apps--admin--sync-management`: 新增 `GET /api/v1/admin/sync/records` 端点；`SyncSessionParams` 增加 `dataType` 字段
- `apps--admin--sync-page-ui`: "开始同步/继续同步/暂停同步" 按钮的显示逻辑从挂载单次检测改为实时表单匹配
- `data-storage--sync-engine--sse-sync-run`: `POST /api/v1/admin/sync/run-stream` 请求体增加 `dataType` 字段；暂停/完成/异常时同步写入 `sync.records.json`

## Impact

| 层 | 文件 | 影响类型 |
|---|------|---------|
| 后端类型 | `src/ai-orchestrator/server/src/routes/admin.ts` | `SyncSessionParams` 加 `dataType`；新增 `SyncRecord`、`SyncRecordsFile` 类型 |
| 后端管理 | 同上 | 新增 `SyncRecordManager` 类（JSON 文件读写 + upsert）；新增 `GET /sync/records`；改造 `run-stream`/`pause` 处理器集成 record 生命周期 |
| 数据文件 | `data/market-data-sync/sync.records.json`（新增） | 持久化会话记录 |
| 前端类型 | `src/apps/admin/web/src/types.ts` | 新增 `SyncRecordResponse` 类型；`SyncSessionResponse` 加 `params.dataType` |
| 前端 API | `src/apps/admin/web/src/api/sync.ts` | 新增 `fetchSyncRecords()` |
| 前端组件 | `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx` | 替换挂载检测为实时匹配；表单 change handler 触发匹配 |
