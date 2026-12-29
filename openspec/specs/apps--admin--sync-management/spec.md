# Admin 后台 — 数据同步管理设计规范

> 版本: v3 | 日期: 2026-06-14 | 状态: 评审修订

---

## Purpose

为系统添加面向管理员的 Web 后台界面，让管理员通过浏览器完成数据同步管理、系统配置等运维操作。第一期聚焦数据同步管理，后续迭代扩展系统配置、用户管理等功能。

### 1.1 角色定义

| 角色 | 界面 | 面向用户 | 性质 |
|------|------|----------|------|
| **项目看板** | `dashboard/`（根目录） | 开发者/技术管理者 | 展示型 — 项目状态概览 |
| **扫描器** | `src/apps/dashboard/web/` | 普通用户 | 操作型 — 执行交易扫描 |
| **Admin 后台** | `src/apps/admin/`（本 spec） | 管理员 | 操作型 — 系统管理运维 |

### 1.2 设计原则

1. **Admin 是应用层的一员** — 放在 `src/apps/admin/`，与 `src/apps/dashboard/` 同级
2. **Admin 无独立后端** — `src/apps/admin/` 仅含前端（`web/`），后端路由全部在 `ai-orchestrator/server/` 中实现，遵循"应用层不创建独立服务"原则
3. **通过编排层访问下层能力** — Admin 前端不直连 sync-engine，所有请求经 `ai-orchestrator` 路由
4. **Phase 2 务实话沟通** — orchestrator 与同步引擎同语言（TypeScript），使用直接 import 而非 gRPC，降低初期复杂度
5. **契约先行** — 同步引擎的操作接口在 proto 中定义，但 Phase 2 通过 import 实现，Phase 3 再切 gRPC

---

## Requirements

### Requirement: Admin 同步管理路由

orchestrator SHALL 在 `/api/v1/admin` 下提供同步管理路由：`POST /sync/run`、`POST /sync/run-auto`、`GET /sync/status`、`GET /sync/status/:exchange`、`GET /sync/sources`、`GET /sync/config`、`PUT /sync/config`、`POST /sync/reset`、`GET /sync/logs`、`GET /sync/logs/:filename`、`GET /sync/health`；所有路由 SHALL 通过 `requireAuth` 校验 `X-API-Key`。运行中的同步任务 SHALL 由并发锁保护，重复触发返回 409。

#### Scenario: 未认证访问管理路由
- **WHEN** 请求缺少有效的 `X-API-Key` 访问 `/api/v1/admin/sync/*`
- **THEN** 返回 401 未认证错误

#### Scenario: 同步任务运行中重复触发
- **WHEN** 已有同步任务正在执行且管理员再次调用 `POST /api/v1/admin/sync/run`
- **THEN** 返回 409 冲突

### Requirement: 配置写入与日志访问安全

`PUT /api/v1/admin/sync/config` SHALL 校验配置后原子写入 `data/market-data-sync/sync.config.json`。`GET /api/v1/admin/sync/logs/:filename` SHALL 仅允许匹配 `/^[a-zA-Z0-9._-]+$/` 的文件名，并校验 `path.resolve` 后的路径仍位于 `data/market-data-sync/logs/` 目录内，防止路径遍历。

#### Scenario: 路径遍历文件名
- **WHEN** 请求 `GET /api/v1/admin/sync/logs/..%2F..%2Fetc%2Fpasswd`
- **THEN** 服务拒绝请求，不读取日志目录外的文件

#### Scenario: 更新同步配置
- **WHEN** 管理员通过 `PUT /api/v1/admin/sync/config` 提交合法配置
- **THEN** 校验通过后原子写入配置文件并返回成功

### Requirement: Admin 前端页面

Admin 前端 SHALL 位于 `src/apps/admin/web/`，不创建独立后端，所有请求经 orchestrator 管理面路由转发。前端 SHALL 提供总览、同步详情、配置和日志四个页面。

#### Scenario: 查看同步总览
- **WHEN** 管理员打开 Admin 后台默认页
- **THEN** 展示各交易所同步状态概览与快速同步入口

## 2. 架构决策记录

### ADR-1: Admin 属于应用层

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | `src/apps/admin/` |
| 备选 | 新增 `src/management/` 层 |
| 理由 | Admin 的"用户"是管理员，本质仍是面向用户的交互应用。遵循架构文档 §5 分层规则：`apps → ai-orchestrator → 下层` |

### ADR-2: 通信方式 — 直接 import（非 gRPC）

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | orchestrator 通过 TypeScript import 直接调用 sync-engine |
| 备选 | gRPC 独立进程 |
| 理由 | 1. orchestrator 与 sync-engine 同为 TypeScript，import 零成本 2. 架构文档 §11 Phase 2 原则："先跑通最小端到端链路" 3. `shared/proto/` 尚未完成 buf 工具链 4. 无跨语言需求时上 gRPC 增加不必要的序列化/进程管理开销 |

### ADR-3: 架构分层

```
src/apps/admin/web/          ← React SPA（管理员界面）
        │ HTTP
src/ai-orchestrator/server/  ← 新增管理面路由
        │ import（同进程）
src/data-storage/sync-engine/ ← 同步引擎（纯 Node 库）
```

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 理由 | 遵循架构文档 §5 静态依赖方向：`apps → ai-orchestrator → data-storage` |

### ADR-4: Admin UI 部署方式

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | orchestrator 通过 `@fastify/static` 托管 |
| 备选 | 独立部署、Nginx 反向代理 |
| 理由 | 与 scanner UI 部署模式一致，单服务部署无需额外运维 |

### ADR-5: scanner 保持现状

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | scanner 继续以独立 HTTP 服务运行，orchestrator 通过 HTTP proxy 调用 |
| 备选 | 重构 scanner 为 import 方式 |
| 理由 | 本 spec 范围仅针对 admin + sync-engine 链路，scanner 的架构调整另行规划 |

---

## 3. 架构总览

### 3.1 系统上下文

```
                            ┌──────────────────────┐
                            │  dashboard/           │  ← 项目看板（纯静态 HTML）
                            │  (开发者/技术管理者)    │
                            └──────────────────────┘

   src/apps/
   ┌─────────────────┐      ┌──────────────────────┐
   │  dashboard/web   │      │  admin/web (本 spec)  │
   │  (普通用户)      │      │  (管理员)             │
   └────────┬────────┘      └──────────┬───────────┘
            │ HTTP                     │ HTTP
            ▼                          ▼
   ┌───────────────────────────────────────────────────┐
   │  ai-orchestrator/server (:4000)                   │
   │                                                    │
   │  ├─ /api/v1/scan*        → HTTP proxy → scanner   │
   │  ├─ /api/v1/order        → stub                    │
   │  ├─ /api/v1/positions    → stub                    │
    │  ├─ /api/v1/admin/sync/* → import → sync-engine   │  ← 新增
    │  ├─ /api/v1/admin/config → import → 配置管理       │  ← 新增（待后续迭代）
    │  ├─ /api/v1/admin/health → import → 系统健康       │  ← 新增
    │  └─ / (静态文件)          → React SPA 托管         │
   │                                                    │
   │  中间件: auth (X-API-Key, 或基于角色的认证)        │
   └──────────────┬────────────────────────────────────┘
                  │
          import  │  （同进程，TypeScript）
                  ▼
   ┌──────────────────────────────────────────┐
   │  data-storage/sync-engine/               │
   │  ├─ SyncManager.run() / runAuto()        │
   │  ├─ SyncStateManager (状态查询)          │
   │  ├─ loadConfig() (配置管理)              │
   │  └─ DuckDBWriter (数据写入)              │
   └──────────────────────────────────────────┘
```

### 3.2 数据流

#### 同步操作流程

```
管理员操作（浏览器）
    │
    ▼
admin/web (React SPA) ──POST /api/v1/admin/sync/run──→
    │                                                    │
    │  orchestrator 路由                                 │
    │  import { SyncManager, ... } from '@.../sync-engine'│
    │  const manager = new SyncManager(config, state, db)│
    │  const reports = await manager.run(exchange, ...)  │
    │                                                    │
    │  { reports: SyncReport[], duration: number }       │
    ◄────────────────────────────────────────────────────┘
    │
    ▼
    展示同步结果（插入行数、耗时、错误列表）
```

#### 状态查询流程

```
admin/web ──GET /api/v1/admin/sync/status──→
    │                                          │
    │  orchestrator 路由                       │
    │  import { SyncStateManager }            │
    │  const state = new SyncStateManager(...) │
    │  const summary = aggregateSessions(      │
    │    state.sessions                        │
    │  )                                       │
    │                                          │
    │  { exchanges: [...], lastUpdated: "..." }│
    ◄──────────────────────────────────────────┘
    │
    ▼
    渲染各交易所状态卡片
```

#### 配置管理流程

```
admin/web ──PUT /api/v1/admin/sync/config──→
    │                                          │
    │  orchestrator 路由                       │
    │  import { loadConfigFromString }         │
    │  const validated = loadConfigFromString( │
    │    JSON.stringify(body)                   │
    │  )  // 纯校验，不涉及文件 I/O             │
    │  if (!validated) → 400                   │
    │  writeFileSync(TMP_PATH, body)            │
    │  rename(TMP_PATH, CONFIG_PATH)  ← 原子   │
    │                                          │
    │  { status: 'ok', path: '...' }          │
    ◄──────────────────────────────────────────┘
```

### 3.3 编排层管理面路由

orchestrator 新增以下路由，统一前缀 `/api/v1/admin`。设计基于 sync-engine 现有能力（`SyncManager` / `SyncStateManager` / `loadConfig`），按业务场景分组：

> **认证说明**：Phase 2 中 "API Key" 即通过 `requireAuth` 中间件校验 `X-API-Key` 请求头（与现有 orchestrator 路由一致）。后续 Phase 4 再引入基于角色的细粒度鉴权。

#### 同步操作

| 方法 | 路径 | 认证 | 映射 sync-engine 能力 | 说明 |
|------|------|------|----------------------|------|
| `POST` | `/admin/sync/run` | API Key | `SyncManager.run(exchange?, interval?, symbols?, full?)` | 手动触发同步 |
| `POST` | `/admin/sync/run-auto` | API Key | `SyncManager.runAuto(exchange?, symbols?)` | 触发自动同步（按 eligibility 判断） |

#### 状态查询

| 方法 | 路径 | 认证 | 映射 sync-engine 能力 | 说明 |
|------|------|------|----------------------|------|
| `GET` | `/admin/sync/status` | API Key | `SyncStateManager` 多维度汇总 | 总体同步状态概览 |
| `GET` | `/admin/sync/status/:exchange` | API Key | `SyncStateManager` 按 exchange 查询 | 单个交易所详细同步状态 |
| `GET` | `/admin/sync/sources` | API Key | `SyncManager.factories` 暴露 | 列出已注册的数据源 |

#### 配置管理

| 方法 | 路径 | 认证 | 映射 sync-engine 能力 | 说明 |
|------|------|------|----------------------|------|
| `GET` | `/admin/sync/config` | API Key | `loadConfig()` | 读取当前同步配置（文件路径：`data/market-data-sync/sync.config.json`） |
| `PUT` | `/admin/sync/config` | API Key | 覆写 `sync.config.json` | 校验后原子写入同步配置 |

#### 运维操作

| 方法 | 路径 | 认证 | 映射 sync-engine 能力 | 说明 |
|------|------|------|----------------------|------|
| `POST` | `/admin/sync/reset` | API Key | `SyncStateManager.resetSession()` | 重置指定会话的同步状态（供重新回填） |
| `GET` | `/admin/sync/logs` | API Key | 读取 `data/market-data-sync/logs/` | 列出同步日志文件清单 |
| `GET` | `/admin/sync/logs/:filename` | API Key | 读取日志文件内容 | 查看指定日志文件（返回末尾 N 行，默认 100） |
| `GET` | `/admin/sync/health` | API Key | 检查 DuckDB 连通性 + 配置文件可读性 | sync-engine 专属健康检查（orchestrator 全局 `/health` 已有） |

---

## 4. API 设计

> 以下类型标记为"复用 sync-engine"的，直接引用 `@hon/edgeloop-market-data-sync` 的导出类型，
> 无需重复定义。其他类型在 orchestrator 侧定义。

### 4.1 POST /api/v1/admin/sync/run

手动触发同步。映射 `SyncManager.run()`。

对应 CLI: `--exchange <name> --interval <period> --symbol <id> --full`

**请求：**

```typescript
{
  /** 数据源名称，如 'OKX'，不传则同步所有已启用数据源 */
  exchange?: string

  /** K 线周期，如 '1h'，不传则同步该数据源的所有配置周期 */
  interval?: string

  /** 指定标的列表，不传则同步该数据源的全部标的 */
  symbols?: string[]

  /** true = 全量回填（忽略增量状态，从最早时间拉取），false = 增量同步 */
  full?: boolean
}
```

**响应：**

```typescript
{
  /** 各数据源的同步报告 */
  reports: SyncReport[]

  /** 所有数据源同步总耗时（ms） */
  duration: number
}
```

其中 `SyncReport` 和 `SyncError` 复用 sync-engine 现有类型：

```typescript
// 来自 @hon/edgeloop-market-data-sync
interface SyncReport {
  exchange: string
  symbolCount: number
  totalRowsInserted: number
  totalDurationMs: number
  errors: SyncError[]
}

interface SyncError {
  symbol: string
  interval: string
  error: string
}
```

**内部实现：**

```typescript
// orchestrator 侧伪代码
import { SyncManager, SyncStateManager, DuckDBWriter, loadConfig } from '@hon/edgeloop-market-data-sync'

// 路径约定（与 sync-engine CLI 共用）
const SYNC_CONFIG_PATH = 'data/market-data-sync/sync.config.json'
const STATE_PATH = 'data/market-data-sync/sync.state.json'
const DB_PATH = 'data/market-data-sync/kline.db'

const config = loadConfig(SYNC_CONFIG_PATH)
const state = new SyncStateManager(STATE_PATH)
const db = new DuckDBWriter(DB_PATH)

await db.initialize()

// 数据源在 orchestrator 启动时一次性注册（static factories，所有请求共享）
// SyncManager.registerSource('OKX', (cfg) => new OkxAdapter({ apiKey: ..., ... }))
// SyncManager.registerSource('TICKFLOW', (cfg) => new TickFlowAdapter({ apiKey: ... }))
// SyncManager.registerSource('PYTDX', (cfg) => new PytdxAdapter({ ... }))

// Phase 2 策略：每次请求创建新的 SyncManager 实例（读写同一份 state/config/db 文件）。
// 后端通过内存锁（如 running 标志位）保证同时只有一个同步在执行，
// 并发请求返回 409 Conflict。后续 Phase 3 可升级为单例长生命周期 Manager。
const manager = new SyncManager(config, state, db)
const reports = await manager.run(exchange, interval, symbols, full)
return { reports, duration: reports.reduce((sum, r) => sum + r.totalDurationMs, 0) }
```

### 4.2 POST /api/v1/admin/sync/run-auto

触发自动同步模式。映射 `SyncManager.runAuto()` —— 按照各数据源的 `autoSync` 配置判断哪些周期需要同步（通过 `getEligibleIntervals` 计算），按周期从小到大的顺序逐一执行。

对应 CLI: `--auto [--exchange <name>] [--symbol <id>]`

**请求：**

```typescript
{
  /** 可选，只同步指定数据源 */
  exchange?: string

  /** 可选，只同步指定标的 */
  symbols?: string[]
}
```

**响应：** 同 §4.1 `POST /api/v1/admin/sync/run`。

### 4.3 GET /api/v1/admin/sync/status

查询整体同步状态概览。汇总所有数据源的同步进度。

**内部实现：** 遍历 `SyncStateManager` 的 `sessions` 树（结构为 `Record<exchange, Record<symbol, Record<interval, SyncSession>>>`），按 exchange 聚合计算统计值。

**响应：**

```typescript
{
  /** 各数据源的同步摘要 */
  exchanges: ExchangeSyncSummary[]

  /** 状态数据的最后更新时间 (ISO 8601) */
  lastUpdated: string
}

interface ExchangeSyncSummary {
  /** 数据源名称 */
  exchange: string

  /** 有同步记录的标的数量 */
  symbolCount: number

  /** 该数据源覆盖的周期种类数 */
  intervalCount: number

  /** 该数据源累计写入的总行数 */
  totalRows: number

  /** 该数据源最近一次同步完成时间 (ISO 8601)，从未同步过为 null */
  lastSyncTime: string | null

  /** 该数据源全量周期中最近同步到的数据时间戳 (Unix ms)，从未同步过为 null。
   *  注：取所有 (symbol, interval) 会话中 lastTimestamp 的最大值，
   *  由 SyncStateManager 的 sessions 树聚合计算，无需查询 DuckDB。 */
  lastDataTime: number | null

  /** 已同步周期的详细状态列表（新增） */
  intervals: IntervalSyncStatus[]

  /** 配置文件中启用的全部周期名称（新增，含未同步的周期，用于前端区分已同步/未同步） */
  configuredIntervals: string[]
}
```

### 4.4 GET /api/v1/admin/sync/status/:exchange

查询指定数据源的详细同步状态。按周期维度聚合。

**响应：**

```typescript
{
  /** 数据源名称 */
  exchange: string

  /** 各周期的同步状态 */
  intervals: IntervalSyncStatus[]
}

interface IntervalSyncStatus {
  /** K 线周期 */
  interval: string

  /** 该周期有同步记录的标的数 */
  symbolCount: number

  /** 该周期累计写入行数 */
  totalRows: number

  /** 该周期最近同步时间 (ISO 8601) */
  lastSyncTime: string | null

  /** 该周期同步到的最后数据时间戳 (Unix ms) */
  lastTimestamp: number

  /** 自上次同步后预估缺失的 K 线根数（新增）。
   *  计算公式: max(0, floor((Date.now() - lastTimestamp) / 周期毫秒数))
   *  仅在 lastTimestamp > 0 时计算，否则为 0。 */
  estimatedMissingBars: number
}
```

### 4.5 GET /api/v1/admin/sync/sources

列出已注册的数据源。读取 `SyncManager.factories` 的 key 集合。

> **注意：** `SyncManager.factories` 当前是 `private static` 字段，需要新增一个 `static getRegisteredSources(): string[]` 方法暴露只读视图。

**响应：**

```typescript
{
  /** 已注册的数据源名称列表 */
  sources: string[]
}
```

**示例响应：**

```json
{
  "sources": ["OKX", "TICKFLOW", "PYTDX"]
}
```

### 4.6 GET /api/v1/admin/sync/config

读取当前同步配置。映射 `loadConfig()`。

配置文件路径：`data/market-data-sync/sync.config.json`（项目根目录相对路径，与 sync-engine CLI 共用）。

**响应：** `SyncConfig`（复用 sync-engine 现有类型）。

```typescript
// @hon/edgeloop-market-data-sync 导出的类型
interface SyncConfig {
  exchanges: Record<string, ExchangeConfig>
}

interface ExchangeConfig {
  enabled: boolean
  intervals: string[]
  symbols: 'all' | string[]
  symbolFilter?: { codePrefixes?: string[]; excludeNamePatterns?: string[]; minListedDays?: number }
  backfill: { batchSize: number; maxConcurrent: number; countPerBatch?: number; adjust?: string }
  incremental?: { intervalMinutes: number }
  request?: { maxRetries?: number; baseDelayMs?: number; maxDelayMs?: number; rateLimitPerMin?: number }
  autoSync?: { enabled: boolean; minIntervalMs?: Record<string, number>; marketType?: 'crypto' | 'a-stock' }
}
```

### 4.7 PUT /api/v1/admin/sync/config

更新同步配置。读取请求体，校验后覆写到 `data/market-data-sync/sync.config.json`。

**实现要点：**

1. **校验** — 使用 `loadConfigFromString(JSON.stringify(body))` 而非 `loadConfig(path)`，避免在校验阶段即读取文件。`validateConfig` 做顶层结构校验（检查 `exchanges`、各 exchange 的 `intervals`/`symbols`/`backfill` 必填字段），嵌套可选字段（`autoSync`、`request` 等）的值有效性在写入前做额外校验。
2. **原子写入** — 先写入临时文件（如 `sync.config.json.tmp`），校验通过后 `rename` 到目标路径（POSIX 保证原子性）。写入前备份原文件为 `sync.config.json.bak`。
3. **配置生效** — Phase 2 中，配置变更后**下一次同步请求**生效（每次请求创建新的 `SyncManager`，读取最新配置文件）。无需重启服务。

**请求：** `SyncConfig`（JSON body，需通过校验）。

**响应：**

```typescript
{
  status: 'ok'
  path: string   // 配置文件的绝对路径
}
```

### 4.8 POST /api/v1/admin/sync/reset

重置指定会话的同步状态，使其可在下次同步时重新全量拉取。映射 `SyncStateManager.resetSession()`。

**请求：**

```typescript
{
  exchange: string      // 必填，数据源名称
  symbol: string        // 必填，标的 ID
  interval: string      // 必填，K 线周期
}
```

**响应：**

```typescript
{
  status: 'ok'
  exchange: string
  symbol: string
  interval: string
}
```

### 4.9 GET /api/v1/admin/sync/logs

列出同步日志文件清单。读取 `data/market-data-sync/logs/` 目录下的 `.log` 文件。

**响应：**

```typescript
{
  logs: SyncLogEntry[]
}

interface SyncLogEntry {
  /** 日志文件名，如 'sync-OKX-2026-06-14-143022-full.log' */
  filename: string

  /** 文件大小（字节） */
  sizeBytes: number

  /** 文件最后修改时间 (ISO 8601) */
  modifiedAt: string
}
```

### 4.10 GET /api/v1/admin/sync/logs/:filename

查看指定日志文件的内容。返回文件尾部内容（默认最近 100 行），避免前端加载超大文件。

> **安全约束**：`filename` 参数必须通过白名单校验，仅允许匹配 `/^[a-zA-Z0-9._-]+$/` 的合法文件名。使用 `path.resolve(logsDir, filename)` 后必须校验结果路径仍在 `data/market-data-sync/logs/` 目录下，防止路径遍历攻击（`../../../etc/passwd`）。

**路径参数：**

| 参数 | 说明 |
|------|------|
| `filename` | 日志文件名，如 `sync-OKX-2026-06-14-143022-full.log` |

**查询参数：**

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `lines` | number | `100` | 返回的行数（从尾部计算），最大 `1000` |

**响应：**

```typescript
{
  filename: string
  sizeBytes: number
  content: string       // 日志文本内容
  linesReturned: number // 实际返回的行数
}
```

---

## 5. Admin UI 设计

### 5.1 技术选型

| 项 | 选择 | 理由 |
|----|------|------|
| 构建工具 | Vite | 与 scanner UI 一致 |
| 框架 | React 19 | 与 scanner UI 一致 |
| 语言 | TypeScript | 项目技术栈 |
| HTTP 客户端 | 原生 fetch | 无需额外库 |
| CSS | 普通 CSS / CSS Modules | 保持轻量 |
| 状态管理 | React useState | 页面状态简单 |
| 路由 | 客户端路由（React state 驱动，不引入 react-router） | 当前页面少，state 切换足够；后续功能增多可升级 |

### 5.2 目录结构

```
src/apps/admin/
├── web/                              ← 前端（React + Vite）
│   ├── index.html
│   ├── vite.config.ts
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx                   ← 左侧导航 + 内容区布局
│   │   ├── App.css
│   │   ├── types.ts                  ← API 类型定义
│   │   ├── api/
│   │   │   └── sync.ts               ← fetch 封装
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.tsx       ← 左侧导航栏
│   │   │   │   └── Header.tsx        ← 顶部栏（标题、状态指示）
│   │   │   ├── sync/
│   │   │   │   ├── SyncOverview.tsx   ← 同步总览（状态卡片 + 同步操作）
│   │   │   │   ├── ExchangeDetail.tsx ← 单个交易所详细状态
│   │   │   │   └── SyncHistory.tsx    ← 同步历史/日志
│   │   │   ├── config/
│   │   │   │   └── SyncConfig.tsx     ← 同步配置管理
│   │   │   └── logs/
│   │   │       └── SyncLogs.tsx       ← 同步日志查看
│   │   └── hooks/
│   │       └── useApiCall.ts          ← 可复用 scanner UI 的 hook
│   ├── package.json
│   └── tsconfig.json
│
└── README.md
```

### 5.3 布局方案

采用**左侧导航栏 + 右侧内容区**的经典后台布局，便于后续功能扩展。

```
┌──────────────────────────────────────────────────┐
│ ┌──────────┐  ┌─────────────────────────────────┐│
│ │          │  │  同步管理                        ││  ← 顶部标题栏
│ │  📊 总览  │  ├─────────────────────────────────┤│
│ │          │  │                                 ││
│ │  🔄 同步  │  │                                 ││
│ │          │  │        内容区                    ││
│ │  ⚙️ 配置  │  │    （根据左侧导航切换）          ││
│ │          │  │                                 ││
│ │  📋 日志  │  │                                 ││
│ │          │  │                                 ││
│ └──────────┘  └─────────────────────────────────┘│
│  左侧导航栏                内容区                  │
└──────────────────────────────────────────────────┘
```

**导航项与页面映射：**

| 导航 | 图标 | 对应页面 | 对应路由 |
|------|------|---------|---------|
| 总览 | 📊 | `SyncOverview` — 各交易所同步状态卡片 + 快速同步操作 | `/admin` (默认) |
| 同步 | 🔄 | `ExchangeDetail` — 选择交易所查看详细同步状态和操作 | `/admin/sync` |
| 配置 | ⚙️ | `SyncConfig` — 同步配置查看/编辑 | `/admin/config` |
| 日志 | 📋 | `SyncLogs` — 同步日志文件列表和查看 | `/admin/logs` |

### 5.4 组件树

```
<App>
  ├── <Sidebar>                         ← 左侧导航栏
  │   ├── Logo / App Title
  │   └── NavItem[]                    ← 导航项列表（总览、同步、配置、日志）
  │         └── NavItem (icon, label, active, onClick)
  │
  └── <ContentArea>                    ← 右侧内容区
      ├── <Header>                     ← 顶部标题栏（当前页面名称 + 状态指示）
      │
      └── <PageContent>                ← 根据导航切换
          ├── <SyncOverview />         ← 总览：各交易所状态卡片 + 快速操作
          │     └── <ExchangeCard />   ← 单个交易所摘要（名称、周期数、行数、状态）
          │
          ├── <ExchangeDetail />       ← 同步详情：选择交易所后的详细状态
          │     ├── 交易所选择器
          │     ├── 周期状态列表
          │     └── 同步操作面板（触发同步、全量/增量切换）
          │
          ├── <SyncConfig />           ← 配置管理
          │     ├── 配置 JSON 编辑器 / 表单
          │     └── 保存 / 重置按钮
          │
          └── <SyncLogs />            ← 日志查看
                ├── 日志文件列表
                └── 日志内容预览
```

### 5.5 页面布局（初版）

#### 总览页（默认页）

```
┌──────────────┬──────────────────────────────────────────────┐
│              │  同步管理                                      │
│  📊 总览      ├──────────────────────────────────────────────┤
│  🔄 同步      │  ┌─ 快速同步 ──────────────────────────────┐  │
│  ⚙️ 配置      │  │  数据源: [全部 ▼]  模式: [增量 ▼]      │  │
│  📋 日志      │  │  [▶ 执行同步]                           │  │
│              │  └──────────────────────────────────────────┘  │
│              │                                                  │
│              │  ┌───────────┐  ┌───────────┐  ┌───────────┐  │
│              │  │  OKX      │  │ TICKFLOW  │  │  PYTDX    │  │
│              │  │ ✅ 已同步  │  │ ✅ 已同步  │  │ ⏳ 同步中  │  │
│              │  │ 3 个周期   │  │ 2 个周期   │  │ 1 个周期   │  │
│              │  │ 1,234 行  │  │ 56,789 行  │  │ 45%       │  │
│              │  └───────────┘  └───────────┘  └───────────┘  │
│              │                                                  │
│              │  ┌─ 最近同步记录 ───────────────────────────┐  │
│              │  │  2026-06-14  OKX  1d   新增 234 行 ✅   │  │
│              │  │  2026-06-14  OKX  5m   新增 1,567 行 ✅ │  │
│              │  │  2026-06-14  PYTDX 1d  新增 890 行 ✅   │  │
│              │  └──────────────────────────────────────────┘  │
└──────────────┴──────────────────────────────────────────────┘
```

#### 同步详情页

```
┌──────────────┬──────────────────────────────────────────────┐
│              │  同步 > OKX                                    │
│  📊 总览      ├──────────────────────────────────────────────┤
│  🔄 同步      │  数据源: [OKX ▼]                              │
│  ⚙️ 配置      │                                                  │
│  📋 日志      │  ┌─ 同步操作 ──────────────────────────────┐  │
│              │  │  周期: [1d ▼]  标的: [全部 ▼]            │  │
│              │  │  [ ] 全量回填    [▶ 执行同步]             │  │
│              │  └──────────────────────────────────────────┘  │
│              │                                                  │
│              │  ┌─ 周期状态 ──────────────────────────────┐  │
│              │  │  周期  │ 标的数 │ 行数   │ 最近同步      │  │
│              │  │  ──────┼───────┼────────┼────────────── │  │
│              │  │  1h    │  100  │ 50,000 │ 06-14 14:30   │  │
│              │  │  4h    │  100  │ 20,000 │ 06-14 12:00   │  │
│              │  │  1D    │  100  │ 10,000 │ 06-13 00:00   │  │
│              │  └──────────────────────────────────────────┘  │
└──────────────┴──────────────────────────────────────────────┘
```

#### 配置页

```
┌──────────────┬──────────────────────────────────────────────┐
│              │  配置                                          │
│  📊 总览      ├──────────────────────────────────────────────┤
│  🔄 同步      │  ┌─ 同步配置 sync.config.json ────────────┐  │
│  ⚙️ 配置      │  │  {                                     │  │
│  📋 日志      │  │    "exchanges": {                      │  │
│              │  │      "OKX": {                           │  │
│              │  │        "enabled": true,                 │  │
│              │  │        "intervals": ["1h","4h","1D"],   │  │
│              │  │        ...                              │  │
│              │  │      }                                  │  │
│              │  │    }                                    │  │
│              │  │  }                                      │  │
│              │  │                                          │  │
│              │  │  [保存]  [重置]                          │  │
│              │  └──────────────────────────────────────────┘  │
└──────────────┴──────────────────────────────────────────────┘
```

#### 日志页

```
┌──────────────┬──────────────────────────────────────────────┐
│              │  日志                                          │
│  📊 总览      ├──────────────────────────────────────────────┤
│  🔄 同步      │  ┌─ 日志文件 ────────────────────────────┐  │
│  ⚙️ 配置      │  │  📄 sync-OKX-2026-06-14-143022-full.log│  │
│  📋 日志      │  │  📄 sync-OKX-2026-06-14-120000-inc.log │  │
│              │  │  📄 sync-PYTDX-2026-06-14-100000-full...│  │
│              │  │  ...                                    │  │
│              │  └──────────────────────────────────────────┘  │
│              │  ┌─ 内容预览 ─────────────────────────────┐  │
│              │  │  [OKX] 进度: 50/100 (50%) | 已插 234...│  │
│              │  │  [OKX] 同步完成: 插入 1000 行          │  │
│              │  └──────────────────────────────────────────┘  │
└──────────────┴──────────────────────────────────────────────┘
```

---

## 6. 实现任务

### Phase 1 — 基础设施

| 任务 | 描述 | 预估 |
|------|------|------|
| 1.1 | 创建 `src/apps/admin/web/` 目录，初始化 Vite + React + TypeScript 项目 | 1h |
| 1.2 | 创建 `src/apps/admin/README.md`，描述包职责和快速开始 | 0.5h |
| 1.3 | 在 `pnpm-workspace.yaml` 中添加 `src/apps/admin/web` 路径 | 0.2h |
| 1.4 | 在 orchestrator 中新增管理面路由文件 `src/ai-orchestrator/server/src/routes/admin.ts` | 1h |
| 1.5 | 在 orchestrator 中添加同步引擎依赖 `@hon/edgeloop-market-data-sync` | 0.3h |
| 1.6 | orchestrator 启动时注册数据源工厂（`SyncManager.registerSource`），并初始化 DuckDB | 1h |

### Phase 2 — 后端 API

| 任务 | 描述 | 预估 |
|------|------|------|
| 2.1 | `SyncManager` 增加 `getRegisteredSources()` 静态方法暴露已注册数据源列表 | 0.5h |
| 2.2 | `SyncStateManager` 增加 `getSessions()` 或专用聚合方法，暴露状态数据供 status 路由使用 | 1h |
| 2.3 | sync-engine 增加文件日志写入能力（复用 stderr 进度输出 → 日志文件），格式 `sync-{exchange}-{date}-{time}-{mode}.log` | 2h |
| 2.4 | 实现 `POST /admin/sync/run` — 调用 `SyncManager.run()`，含并发锁保护（运行中返回 409） | 2h |
| 2.5 | 实现 `POST /admin/sync/run-auto` — 调用 `SyncManager.runAuto()`，复用并发锁 | 1h |
| 2.6 | 实现 `GET /admin/sync/status` — 遍历 `SyncStateManager` 聚合各交易所状态 | 2h |
| 2.7 | 实现 `GET /admin/sync/status/:exchange` — 查询单个交易所各周期状态 | 1h |
| 2.8 | 实现 `GET /admin/sync/sources` — 返回已注册数据源列表 | 0.5h |
| 2.9 | 实现 `GET /admin/sync/config` — 调用 `loadConfig()` 读取同步配置 | 1h |
| 2.10 | 实现 `PUT /admin/sync/config` — 校验 + 原子写入配置到 `sync.config.json` | 2h |
| 2.11 | 实现 `POST /admin/sync/reset` — 调用 `SyncStateManager.resetSession()` | 1h |
| 2.12 | 实现 `GET /admin/sync/logs` 和 `GET /admin/sync/logs/:filename`（含路径遍历防护） | 2h |
| 2.13 | 实现 `GET /admin/sync/health` — 检查 DuckDB 连通性 + 配置文件可读性 | 0.5h |
| 2.14 | 路由注册到 orchestrator `index.ts`，通过 `preHandler: requireAuth` 中间件做 API Key 鉴权 | 1h |

### Phase 3 — 前端 UI

| 任务 | 描述 | 预估 |
|------|------|------|
| 3.1 | 实现 `api/sync.ts` — 封装所有 admin API 的 fetch 调用 | 1h |
| 3.2 | 实现 `layout/Sidebar.tsx` — 左侧导航栏（总览/同步/配置/日志） | 1h |
| 3.3 | 实现 `sync/SyncOverview.tsx` — 总览页：状态卡片 + 快速同步 + 最近记录 | 3h |
| 3.4 | 实现 `sync/ExchangeDetail.tsx` — 同步详情页：交易所选择和周期状态 | 2h |
| 3.5 | 实现 `config/SyncConfig.tsx` — 配置查看/编辑 | 2h |
| 3.6 | 实现 `logs/SyncLogs.tsx` — 日志文件列表和内容查看 | 2h |
| 3.7 | 实现 `App.tsx` — 左侧导航 + 内容区布局组装 | 1h |
| 3.8 | orchestrator 托管 admin 前端静态文件（`@fastify/static`） | 0.5h |

### Phase 4 — 测试与完善

| 任务 | 描述 | 预估 |
|------|------|------|
| 4.1 | orchestrator 管理面路由单元测试 | 2h |
| 4.2 | Admin UI 组件测试 | 2h |
| 4.3 | 端到端集成测试：admin UI → orchestrator → sync-engine | 2h |
| 4.4 | 更新 `ecosystem.config.js` 添加 orchestrator 进程配置（如需要） | 0.3h |
| 4.5 | 更新项目看板 `dashboard/data/inventory.json` | 0.2h |

---

## 7. 未包含（后续迭代）

- 用户管理（登录/注册/权限）
- API Key 管理
- 系统日志查看
- 交易引擎管理界面
- 历史同步趋势图
- WebSocket 实时推送同步进度
- 通知/告警配置

---

## 8. 关联文档

- [系统架构总览](../global/architecture-overview.md)
- [编排层基础设施规范](../ai-orchestrator--server/spec.md)
- [同步引擎自动同步规范](../data-storage--sync-engine--auto-sync/spec.md)
- [同步引擎适配器规范](../data-storage--sync-engine--adapters/spec.md)
- [项目看板设计规范](../global/project-dashboard.md)
- [Scanner UI 设计规范](../apps--dashboard--scanner-ui/spec.md)
