# SSE 流式同步运行

## Purpose

后端 SSE 流式同步端点规范，支持通过 Server-Sent Events 实时推送同步进度日志和完成状态。

## Requirements

### Requirement: SSE 流式同步端点

后端 SHALL 新增 `POST /api/v1/admin/sync/run-stream` SSE 端点。

该端点 SHALL 接受和现有 `/sync/run` 相同的请求体参数（`exchange`、`intervals`、`mode` 等），额外增加 `mode` 字段（`"full"` / `"incremental"`）。

端点 SHALL 与 `POST /api/v1/admin/sync/run` 共享同步执行锁（`acquireLock`/`releaseLock`），保证同一时间只有一个同步在执行。

#### Scenario: 发起 SSE 同步请求

- **WHEN** 客户端 POST 到 `/api/v1/admin/sync/run-stream`
- **THEN** 响应 Content-Type 为 `text/event-stream`
- **THEN** 服务器开始执行同步并推送日志行

#### Scenario: 已有同步在执行时返回 409

- **WHEN** 已有同步在执行中，收到新的 `/sync/run-stream` 请求
- **THEN** 返回 409 Conflict，内容为 `{"code":"SYNC_RUNNING","message":"同步正在执行中，请稍后重试"}`

### Requirement: SSE 事件格式

端点 SHALL 按以下格式推送事件：

**log 事件**：`event: log\ndata: {行内容}\n\n`

**complete 事件**：`event: complete\ndata: {"status":"ok","totalRows":1500,"durationMs":45000}\n\n` 或 `event: complete\ndata: {"status":"error","message":"错误描述"}\n\n`

> 注：实际 `data:` 后的内容是一个 JSON 字符串。对于 `log` 事件，内容是 `{"line":"[时间戳] 日志消息"}` 的 JSON；对于 `complete` 事件，内容是完整的 JSON 对象。

**keepalive**：每 15 秒发送 `: keepalive\n\n` 注释行维持连接。

#### Scenario: 推送 log 事件
- **WHEN** 同步过程中 `SyncLogger.log()` 被调用
- **THEN** 推送 `event: log\ndata: {"line":"[2026-06-14T10:30:01.000Z] 开始同步 OKX 1h"}\n\n`

#### Scenario: 同步完成后推送 complete 事件
- **WHEN** 同步执行完成
- **THEN** 推送 `event: complete\ndata: {"status":"ok","totalRows":1500,"durationMs":45000}\n\n`
- **THEN** 关闭连接

### Requirement: SyncManager 新增 onLog 回调

`SyncManager` 类 SHALL 支持可选的 `onLog` 回调函数：`onLog?: (line: string) => void`。

每次 `SyncLogger.log()` 被调用时，如果 `onLog` 已设置，SHALL 调用 `onLog(line)`。

此回调 SHALL 是注入式的（通过构造参数或方法参数），而非全局事件。

#### Scenario: 设置 onLog 回调

- **WHEN** 创建 `SyncManager` 实例时传入 `onLog` 回调
- **THEN** 每次日志写入时回调被触发
- **THEN** 回调接收完整的日志行字符串（含时间戳）
