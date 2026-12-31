# global--database-url-config Specification

## Purpose

规定 `src/` 下运行时服务获取数据库连接串的唯一来源为环境变量 `DATABASE_URL`，并要求源码中不得出现含凭据的硬编码连接串回退。本次受约束的服务：AI 编排层（orchestrator）、sync-engine CLI、Strategy Runner 服务端。不在本次范围（既有行为）：`services/trading` 已 fail-fast、`services/live-trading` 的 `DATABASE_URL` 可选；`scripts/` 下的一次性运维脚本、测试夹具与 TSDoc 示例不在约束内。

## ADDED Requirements

### Requirement: 数据库连接串只来自环境变量

运行时服务 SHALL 仅从环境变量 `DATABASE_URL` 读取 PostgreSQL 连接串，源码中 SHALL NOT 包含带明文凭据的默认连接串回退。

#### Scenario: 源码中无硬编码凭据回退
- **WHEN** 在 `src/` 运行时代码（排除测试文件、TSDoc 示例）中搜索 `DATABASE_URL ||` 模式
- **THEN** 不存在任何 `DATABASE_URL || 'postgres://...'` 形式的回退

### Requirement: orchestrator 启动缺少 DATABASE_URL 时失败

编排层服务 SHALL 在启动初始化数据库时要求 `DATABASE_URL` 已设置；缺失时 SHALL 以明确包含 `DATABASE_URL` 字样的错误中止启动，不得静默使用默认凭据连接本地数据库。

#### Scenario: 缺少 DATABASE_URL 启动编排层
- **WHEN** 未设置 `DATABASE_URL` 环境变量时启动 `@hon/edgeloop-orchestrator`
- **THEN** 启动失败，日志/错误信息包含 `DATABASE_URL`

### Requirement: orchestrator admin 同步路由缺少 DATABASE_URL 时返回错误

`routes/admin.ts` 中触发同步的端点（`/api/v1/admin/sync/run`、`/sync/run-stream`、`/sync/run-auto`）SHALL 在 `DATABASE_URL` 缺失时返回错误且消息包含 `DATABASE_URL`，并 SHALL 释放同步锁：`/sync/run` 与 `/sync/run-auto` 返回 HTTP 500；`/sync/run-stream` 为 SSE，已返回 200 流，改为推送 `complete` 事件且 `status` 为 `error`、`message` 含 `DATABASE_URL`。

#### Scenario: 未配置 DATABASE_URL 时触发手动同步
- **WHEN** 未设置 `DATABASE_URL`，POST `/api/v1/admin/sync/run`
- **THEN** 返回 HTTP 500，message 包含 `DATABASE_URL`，且后续请求不被锁阻塞（返回 409 以外的状态）

#### Scenario: 未配置 DATABASE_URL 时触发流式同步
- **WHEN** 未设置 `DATABASE_URL`，POST `/api/v1/admin/sync/run-stream`
- **THEN** SSE 推送 `event: complete`，payload `status` 为 `error` 且 `message` 包含 `DATABASE_URL`，同步锁被释放

### Requirement: sync-engine CLI 与 strategy-runner 的缺失处理

sync-engine CLI SHALL 在缺少 `DATABASE_URL` 时抛出包含 `DATABASE_URL` 的错误并以非零状态退出。Strategy Runner 服务端 SHALL 在缺少 `DATABASE_URL` 时跳过 DataStore 初始化并记录警告日志，服务继续提供不依赖 DataStore 的路由。

#### Scenario: CLI 缺少 DATABASE_URL
- **WHEN** 未设置 `DATABASE_URL` 运行 sync-engine CLI
- **THEN** 进程以非零状态退出，错误信息包含 `DATABASE_URL`

#### Scenario: Runner 缺少 DATABASE_URL 启动
- **WHEN** 未设置 `DATABASE_URL` 启动 Strategy Runner
- **THEN** 服务正常启动，日志包含 DataStore 未初始化的警告，`/health` 可用
