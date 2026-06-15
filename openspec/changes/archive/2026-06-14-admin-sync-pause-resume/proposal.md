## Why

Admin 后台当前使用 React state 驱动页面切换，URL 不随页面变化，无法直接通过 URL 定位到具体页面。同时同步页面的按钮只有简单的"执行中/禁用"二态，缺少暂停/继续/断点续传能力，用户刷新或关闭页面后同步进度丢失。

## What Changes

1. **URL 路由** — 引入 react-router-dom HashRouter，使每个页面有独立 URL（如 `/admin/#/sync`、`/admin/#/config`），支持直接通过 URL 访问具体页面
2. **同步按钮状态机** — 同步按钮支持三态：开始同步 → 暂停同步（保存 checkpoint）→ 继续同步（断点续传），用户可主动暂停/恢复同步
3. **beforeunload 保护** — 同步进行中时刷新/关闭页面，浏览器弹窗确认
4. **断点续传 + 断线自动保存** — 后端 SSE 断开后启动 30s 等待，超时自动保存 checkpoint（plan C）；用户回来后自动检测未完成 session 并提示续传
5. **后端 Session 管理** — 用 `SyncSession` 对象替代简单 `isRunning` 布尔锁，支持查询当前同步状态；新增 `POST /sync/pause` 和 `GET /sync/session` API
6. **SyncManager 优雅停止** — 增加 `AbortSignal` 支持，暂停时在安全边界停止并保存 checkpoint

## Capabilities

### New Capabilities
- `apps--admin--sync-pause-resume`: 同步暂停/续传能力，包含后端 session 管理、pause API、session API、断线自动保存和前端状态机交互

### Modified Capabilities
- `apps--admin--sync-page-ui`: 同步按钮从不带状态的"开始/禁用"改为三态状态机（开始/暂停/继续）；增加 beforeunload 保护；URL 随页面切换
- `apps--admin--navigation-restructure`: 菜单导航从 React state 驱动改为 HashRouter 驱动，URL 随页面切换
- `data-storage--sync-engine--sse-sync-run`: SSE 端点增加 AbortSignal 传递和断线 linger 超时自动保存逻辑

## Impact

- **前端**: 新增 react-router-dom 依赖；App.tsx 改为 HashRouter 路由；ExchangeDetail.tsx 状态机重写
- **后端**: admin.ts 增加 session 管理、pause/session API；SyncManager 增加可选 AbortSignal
- **接口变更**: 新增 `POST /api/v1/admin/sync/pause`、`GET /api/v1/admin/sync/session`；`run-stream` 行为变更（断线不再立即停同步）
- **配置**: 无
- **数据**: session 状态不持久化（重启后丢失），checkpoint 由 SyncStateManager 的 JSON 文件持久化
