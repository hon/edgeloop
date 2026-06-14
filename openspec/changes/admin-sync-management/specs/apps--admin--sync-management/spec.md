# Admin 后台 — 数据同步管理 规范

> 完整设计文档：`openspec/specs/apps--admin--sync-management/spec.md`（v3）
> 本文件聚焦 requirements + scenarios，供 OpenSpec 验证使用。

## ADDED Requirements

### Requirement: Admin REST API — 手动触发同步

系统 SHALL 提供 `POST /api/v1/admin/sync/run` 端点，允许管理员手动触发数据同步。请求可指定 exchange、interval、symbols、full 参数。内部调用 `SyncManager.run()` 执行同步，返回各数据源的 `SyncReport[]`。并发请求（同步正在执行中）SHALL 返回 409 Conflict。

#### Scenario: 管理员手动触发增量同步
- **WHEN** 管理员发送 POST /api/v1/admin/sync/run，body 为 `{ exchange: "OKX", interval: "1h" }`
- **THEN** 系统执行 OKX 数据源 1h 周期的增量同步，返回 `{ reports: [...], duration: 12345 }`，HTTP 200

#### Scenario: 管理员手动触发全量回填
- **WHEN** 管理员发送 POST /api/v1/admin/sync/run，body 为 `{ exchange: "OKX", full: true }`
- **THEN** 系统重置指定交易所的同步状态，从最早时间全量回填，返回完整报告

#### Scenario: 同步已在执行中
- **WHEN** 管理员发送 POST /api/v1/admin/sync/run，但上一个同步请求尚未完成
- **THEN** 系统返回 HTTP 409 Conflict，`{ code, message: "同步正在执行中，请稍后重试" }`

#### Scenario: 未认证请求
- **WHEN** 请求不携带有效的 `X-API-Key` 头部（且 `ORCHESTRATOR_API_KEY` 环境变量已设置）
- **THEN** 系统返回 HTTP 401 Unauthorized

---

### Requirement: Admin REST API — 自动同步

系统 SHALL 提供 `POST /api/v1/admin/sync/run-auto` 端点，触发自动同步模式。内部调用 `SyncManager.runAuto()`，按各数据源的 `autoSync` 配置判断哪些周期需要同步。复用与 `run` 相同的并发锁。

#### Scenario: 自动同步按 eligibility 判断
- **WHEN** 管理员发送 POST /api/v1/admin/sync/run-auto，未指定 exchange
- **THEN** 系统遍历所有启用了 autoSync 的数据源，对各 eligibility 周期执行同步，返回报告列表

---

### Requirement: Admin REST API — 同步状态总览

系统 SHALL 提供 `GET /api/v1/admin/sync/status` 端点，返回所有数据源的同步状态概览（按 exchange 聚合：symbolCount、intervalCount、totalRows、lastSyncTime、lastDataTime）。

#### Scenario: 查询总体同步状态
- **WHEN** 管理员发送 GET /api/v1/admin/sync/status
- **THEN** 系统返回 `{ exchanges: [{ exchange, symbolCount, intervalCount, totalRows, lastSyncTime, lastDataTime }], lastUpdated }`，HTTP 200

---

### Requirement: Admin REST API — 单交易所状态详情

系统 SHALL 提供 `GET /api/v1/admin/sync/status/:exchange` 端点，返回指定数据源按周期维度聚合的详细同步状态。

#### Scenario: 查询 OKX 交易所详细状态
- **WHEN** 管理员发送 GET /api/v1/admin/sync/status/OKX
- **THEN** 系统返回 `{ exchange: "OKX", intervals: [{ interval, symbolCount, totalRows, lastSyncTime, lastTimestamp }] }`，HTTP 200

#### Scenario: 查询不存在的数据源
- **WHEN** 管理员发送 GET /api/v1/admin/sync/status/UNKNOWN
- **THEN** 系统返回 HTTP 404，`{ code, message: "数据源 UNKNOWN 未注册" }`

---

### Requirement: Admin REST API — 已注册数据源列表

系统 SHALL 提供 `GET /api/v1/admin/sync/sources` 端点，返回已注册的数据源名称列表。

#### Scenario: 查询数据源列表
- **WHEN** 管理员发送 GET /api/v1/admin/sync/sources
- **THEN** 系统返回 `{ sources: ["OKX", "TICKFLOW", "PYTDX"] }`，HTTP 200

---

### Requirement: Admin REST API — 读取同步配置

系统 SHALL 提供 `GET /api/v1/admin/sync/config` 端点，返回当前 `sync.config.json` 的同步配置内容。映射 `loadConfig()`。

#### Scenario: 读取当前配置
- **WHEN** 管理员发送 GET /api/v1/admin/sync/config
- **THEN** 系统返回 `SyncConfig` 对象，HTTP 200

---

### Requirement: Admin REST API — 更新同步配置

系统 SHALL 提供 `PUT /api/v1/admin/sync/config` 端点，接受 JSON body（`SyncConfig` 格式），校验通过后原子写入 `sync.config.json`。写入前备份原文件为 `.bak`。

#### Scenario: 成功更新配置
- **WHEN** 管理员发送 PUT /api/v1/admin/sync/config，body 为合法的 SyncConfig JSON
- **THEN** 系统先备份原文件 → 写入临时文件 → rename 到目标路径，返回 `{ status: "ok", path }`，HTTP 200

#### Scenario: 配置格式非法
- **WHEN** 管理员发送 PUT /api/v1/admin/sync/config，body 缺少 exchanges 字段
- **THEN** 系统返回 HTTP 400，`{ code, message: "配置缺少 exchanges" }`

---

### Requirement: Admin REST API — 重置同步会话

系统 SHALL 提供 `POST /api/v1/admin/sync/reset` 端点，允许管理员重置指定 (exchange, symbol, interval) 的同步状态，使其可在下次同步时重新全量拉取。

#### Scenario: 重置成功
- **WHEN** 管理员发送 POST /api/v1/admin/sync/reset，body 为 `{ exchange: "OKX", symbol: "BTC-USDT", interval: "1h" }`
- **THEN** 系统调用 `SyncStateManager.resetSession()`，返回 `{ status: "ok", exchange, symbol, interval }`，HTTP 200

---

### Requirement: Admin REST API — 日志文件列表

系统 SHALL 提供 `GET /api/v1/admin/sync/logs` 端点，返回 `data/market-data-sync/logs/` 目录下的日志文件清单（filename、sizeBytes、modifiedAt）。

#### Scenario: 列出日志文件
- **WHEN** 管理员发送 GET /api/v1/admin/sync/logs
- **THEN** 系统返回 `{ logs: [{ filename, sizeBytes, modifiedAt }] }`，HTTP 200

#### Scenario: 日志目录不存在
- **WHEN** 管理员发送 GET /api/v1/admin/sync/logs，但 `data/market-data-sync/logs/` 目录不存在
- **THEN** 系统返回 `{ logs: [] }`，HTTP 200

---

### Requirement: Admin REST API — 日志内容查看

系统 SHALL 提供 `GET /api/v1/admin/sync/logs/:filename?lines=N` 端点，返回指定日志文件的尾部 N 行内容（默认 100，最大 1000）。必须对 filename 参数做白名单校验（`/^[a-zA-Z0-9._-]+$/`）和路径遍历防护。

#### Scenario: 查看日志尾部内容
- **WHEN** 管理员发送 GET /api/v1/admin/sync/logs/sync-OKX-2026-06-14.log?lines=50
- **THEN** 系统返回 `{ filename, sizeBytes, content, linesReturned: 50 }`，HTTP 200

#### Scenario: 路径遍历攻击
- **WHEN** 管理员发送 GET /api/v1/admin/sync/logs/../../../etc/passwd
- **THEN** 系统拒绝请求，返回 HTTP 400，`{ code, message: "无效的文件名" }`

#### Scenario: 文件不存在
- **WHEN** 管理员发送 GET /api/v1/admin/sync/logs/nonexistent.log
- **THEN** 系统返回 HTTP 404，`{ code, message: "日志文件不存在" }`

---

### Requirement: Admin REST API — sync-engine 健康检查

系统 SHALL 提供 `GET /api/v1/admin/sync/health` 端点，检查 DuckDB 连通性（执行 `SELECT 1`）和配置文件可读性。

#### Scenario: 健康检查通过
- **WHEN** DuckDB 可连接且配置文件可读
- **THEN** 系统返回 `{ status: "ok", duckdb: "connected", config: "readable" }`，HTTP 200

#### Scenario: DuckDB 不可用
- **WHEN** DuckDB 连接失败（数据库文件不存在或损坏）
- **THEN** 系统返回 HTTP 503，`{ status: "degraded", duckdb: { error } }`

---

### Requirement: Admin UI — 左侧导航布局

Admin 前端 SHALL 使用左侧导航栏 + 右侧内容区的经典后台布局。导航项包括：总览（默认）、同步、配置、日志。路由切换通过 React state 驱动。

#### Scenario: 页面切换
- **WHEN** 管理员点击左侧导航栏的"同步"项
- **THEN** 系统切换到同步详情页面，导航项高亮，URL 更新为 `/admin/sync`

---

### Requirement: Admin UI — 同步总览页面

总览页面 SHALL 展示各数据源的同步状态卡片（exchange 名称、周期数、累计行数、同步时间指示），并提供快速同步操作面板。

#### Scenario: 加载总览数据
- **WHEN** 管理员访问 `/admin`（默认页）
- **THEN** 系统调用 `GET /api/v1/admin/sync/status` 和 `GET /api/v1/admin/sync/sources`，渲染各数据源状态卡片

#### Scenario: 快速执行同步
- **WHEN** 管理员在总览页选择数据源和模式，点击"执行同步"
- **THEN** 系统调用 `POST /api/v1/admin/sync/run` 并展示同步结果

---

### Requirement: Admin UI — 同步详情页

同步详情页 SHALL 允许管理员选择数据源，查看该数据源各周期的详细同步状态，并提供同步操作。

#### Scenario: 选择交易所查看详情
- **WHEN** 管理员在详情页选择 OKX 交易所
- **THEN** 系统调用 `GET /api/v1/admin/sync/status/OKX`，渲染各周期状态表格（周期、标的数、行数、最近同步时间）

---

### Requirement: Admin UI — 配置页

配置页 SHALL 展示当前 `sync.config.json` 内容，提供 JSON 编辑器，支持保存和重置。

#### Scenario: 编辑并保存配置
- **WHEN** 管理员修改配置 JSON 后点击"保存"
- **THEN** 系统调用 `PUT /api/v1/admin/sync/config`，成功则显示保存成功提示

---

### Requirement: Admin UI — 日志页

日志页 SHALL 展示同步日志文件列表，支持点击查看日志文件尾部内容。

#### Scenario: 查看日志文件内容
- **WHEN** 管理员点击某个日志文件
- **THEN** 系统调用 `GET /api/v1/admin/sync/logs/:filename?lines=100`，渲染日志内容预览

---

### Requirement: SyncEngine 增强 — 已注册数据源查询

`SyncManager` SHALL 新增 `static getRegisteredSources(): string[]` 方法，暴露 `private static factories` 的 key 集合。

#### Scenario: 查询已注册数据源
- **WHEN** 调用 `SyncManager.getRegisteredSources()`
- **THEN** 返回已注册的数据源名称数组（如 `["OKX", "TICKFLOW", "PYTDX"]`）

---

### Requirement: SyncEngine 增强 — 文件日志写入

SyncEngine SHALL 具备将同步过程输出记录到日志文件的能力，文件命名格式为 `sync-{exchange}-{date}-{time}-{mode}.log`。

#### Scenario: 同步执行时写入日志
- **WHEN** `SyncManager.run()` 执行时启用了日志功能
- **THEN** 同步进度、完成/跳过、错误信息均写入对应的日志文件

---

### Requirement: Orchestrator 启动初始化 — 数据源注册

Orchestrator 在启动时 SHALL 注册所有已知数据源工厂（OKX、TICKFLOW、PYTDX 等），并初始化 DuckDB 连接。

#### Scenario: 启动时注册数据源
- **WHEN** orchestrator 启动
- **THEN** `SyncManager.registerSource()` 被调用注册所有可用数据源，DuckDB 表结构自动初始化/迁移
