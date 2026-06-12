# 数据管道重构：消除 DataSourcePlugin 与统一数据流

> 最后更新: 2026-06-12 | 状态: 评估通过，方案已补全（v1.1）

---

## 1. 背景

当前系统的市场数据获取经历了两次演变：

**阶段一（直接 API）：** 消费者通过 `OkxPlugin` / `TickFlowPlugin`（实现 `DataSourcePlugin` 接口）直接调用远程 API，各插件负责将平台特有格式映射为统一 `MarketDataEvent`。

**阶段二（sync-engine 引入）：** 为应对平台限流和离线回测需求，增加了 `sync-engine` 层——定时从 API 拉取数据写入 DuckDB，消费者通过 `LocalDataSourcePlugin` 从 DuckDB 读取。

阶段二在架构上解决了限流问题，但引入了新的架构矛盾。本文档分析这些矛盾并给出重构方案。

---

## 2. 老架构的问题

### 2.1 整体架构图（现状）

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          Consumer (Scanner / 回测等)                      │
│  plugins["okx"] 或 plugins["tickflow"] 或 plugins["local"]               │
│  通过 DataSourcePlugin 接口无差别调用                                     │
└──────┬──────────────────┬──────────────────────┬────────────────────────┘
       │                  │                      │
       │     ┌────────────▼───────────┐          │
       │     │  DataSourcePlugin 接口   │          │
       │     │  (market-interface/data │          │
       │     │   /src/plugin.ts)       │          │
       │     └────────────┬───────────┘          │
       │                  │                      │
  ┌────▼─────┐    ┌──────▼──────┐    ┌──────────▼───────┐
  │local     │    │OkxPlugin    │    │TickFlowPlugin     │
  │plugin    │    │             │    │                   │
  │          │    │ impl        │    │ impl              │
  │从 DuckDB │    │DataSource   │    │DataSource         │
  │读取      │    │Plugin       │    │Plugin             │
  │          │    │             │    │                   │
  │LocalDb   │    │OkxClient    │    │TickFlowClient     │
  │(duckdb)  │    │(HTTP)       │    │(HTTP)             │
  └────┬─────┘    └──────┬──────┘    └─────────┬─────────┘
       │                 │                      │
       │           ┌─────▼──────────┐           │
       │           │  OKX API       │           │
       │           └────────────────┘           │
       │                              ┌─────────▼──────────┐
       │                              │  TickFlow API      │
       │                              └────────────────────┘
       │
       │     ┌─────────────────────────────────────────────────────┐
       │     │  sync-engine                                         │
       │     │                                                     │
       │     │  OkxSource ──包装──► OkxPlugin(DataSourcePlugin)     │
       │     │                        └─► OkxClient ──► OKX API    │
       │     │                                                     │
       │     │  TickFlowSource ─包装──► TickFlowPlugin(DataSource  │
       │     │                          Plugin) ──► Client ──► API │
       │     │                                                     │
       │     │  SyncManager ──► DuckDBWriter ──► DuckDB(kline.db)  │
       └─────┼───────────────────────────────────────────────────┘
             │
      ┌──────▼──────┐
      │   DuckDB    │
      │  kline.db   │
      │ crypto / a  │
      └─────────────┘
```

### 2.2 问题一：DataSourcePlugin 已成多余层

`DataSourcePlugin` 存在的原始理由是：**各数据平台返回格式不同，需要统一接口抹平差异**。

```
消费者 ──► DataSourcePlugin ──► OKX API（OKX 格式）
                              ──► TickFlow API（TickFlow 格式）
```

引入 sync-engine 后，数据流动变为：

```
sync-engine ──► DuckDB（统一 schema）──► local-store ──► 消费者
```

**格式化矛盾在 sync-engine 写入 DuckDB 时已经解决了。** DuckDB 中的 `kline_crypto` 和 `kline_a` 表是统一 schema，无论数据来自哪个平台。`LocalDataSourcePlugin` 从 DuckDB 读取时读取的本就是统一格式，不再需要 DataSourcePlugin 做格式抹平。

现状中 `LocalDataSourcePlugin` 做的事只有：

```typescript
class LocalDataSourcePlugin implements DataSourcePlugin {
  async fetchHistorical(query) {
    const rows = await this.db.query(sql, ...)   // 从 DuckDB 读统一格式
    return rows.map(r => ({
      meta: { source: 'local', ... },            // 打标签
      payload: { ...r },                         // 已经是统一格式
    }))
  }
}
```

DataSourcePlugin 从「解决核心矛盾的抽象」退化成了「打标签的包装层」。

### 2.3 问题二：sync-engine 内部反向依赖 DataSourcePlugin

```typescript
// sync-engine/src/source/okx-source.ts
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'

export class OkxSource implements SyncSource {
  private plugin: OkxPlugin  // ← sync-engine 依赖了本该属于消费者侧的插件

  async fetchKlines(...) {
    const events = await this.plugin.fetchHistorical(...)  // 走 DataSourcePlugin 接口
    return events.map(evt => ({                             // 再拆包成 RawKlineRow
      timestampStart: evt.meta.timestamp,                   // 拆包，浪费
      open: p.open,
      ...
    }))
  }
}
```

`OkxPlugin` 本属于 `market-interface/plugins/`（消费者侧），但 `sync-engine/data-storage/sync-engine/` 反向依赖了它，导致：

- `sync-engine` 需要将 `@hon/trading-agents/market-data-okx-plugin` 作为依赖
- 数据流多了一层无意义的打包-拆包（`RawRow → MarketDataEvent → RawRow`）
- 职责混淆：`DataSourcePlugin` 同时扮演了「消费者统一接口」和 「sync-engine HTTP 客户端」两个角色

### 2.4 问题三：local 插件与其他插件不是同一类事物

`local` 插件放在 `market-interface/plugins/local/`，与 `okx`/`tickflow` 并列。但：

| 维度 | OkxPlugin | TickFlowPlugin | LocalDataSourcePlugin |
|------|-----------|---------------|---------------------|
| 数据来源 | 远程 API | 远程 API | 本地 DuckDB |
| 网络依赖 | 是 | 是 | 否 |
| 实时订阅 | 理论上支持 | 理论上支持 | 不支持（throw error） |
| 本质角色 | **数据生产者** | **数据生产者** | **数据消费者（从 sync 产出的 DB 读）**|

`local` 是一个**存储层读取服务**，不是**数据源**。它放在 `plugins/` 下混淆了架构层次。

### 2.5 问题四：schema 定义与消费耦合

`DuckDBWriter`（在 `sync-engine` 中）定义了 `kline_crypto` 和 `kline_a` 的表结构。`LocalDataSourcePlugin`（在 `plugins/local/` 中）的 SQL 查询硬编码了这些表的字段名。二者散落在两个包中，新增一张表需要同步修改两处。

---

## 3. 新架构设计

### 3.1 核心变化

1. **移除 DataSourcePlugin**（`market-interface/data/src/plugin.ts` 及相关代码）—— 它已完成历史使命
2. **sync-engine 的 SyncSource 升级为正式插件系统**—— 每个平台一个 adapter，直连 API，直接映射到统一行格式
3. **新增 LocalDataStore**—— 统一的 DuckDB 读取服务，取代 LocalDataSourcePlugin
4. **代码归拢**—— 各平台的 client/mappers/types 从 `plugins/` 搬到 `sync-engine/sources/` 下

### 3.2 新架构图

```
┌──────────────────────────────────────────────────────────────────────────┐
│                      Consumer (Scanner / 回测等)                          │
│                                                                          │
│  localStore.query({ symbol: 'OKX:BTC-USDT', ... })                       │
│  localStore.batch([...])                                                 │
│  localStore.getAvailableSymbols()                                        │
│                                                                          │
│  不再通过 DataSourcePlugin 接口                                           │
│  直接调用 LocalDataStore                                                 │
└──────────────────────────────┬───────────────────────────────────────────┘
                               │
                               ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                    LocalDataStore                                        │
│  (market-interface/data/src/local-store.ts)                              │
│                                                                          │
│  统一本地数据读取服务，不伪装 subscribe/unsubscribe                         │
│                                                                          │
│  query(options) ──► DuckDB ──► MarketDataEvent[]                         │
│  batch(queries)  ──► DuckDB ──► MarketDataEvent[][]                      │
│  getAvailableSymbols() ──► DuckDB ──► SymbolDescriptor[]                 │
│  getSyncStatus() ──► DuckDB + sync-state ──► SyncStatus                 │
│                                                                          │
│  内部通过统一的 schema 元信息自动路由到正确的表                              │
└──────────────────────────────┬───────────────────────────────────────────┘
                               │
                               ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                          DuckDB                                          │
│                     (data/market-data-sync/kline.db)                      │
│                                                                          │
│  kline_crypto (exchange, symbol, interval, timestamp_start, OHLCV, ...)  │
│  kline_a      (instrument_id, interval, date_closed, OHLCV, amount, ...) │
│  sync_state   (exchange, symbol, interval, last_sync, ...)               │
└──────────────────────────────┬───────────────────────────────────────────┘
                               │
                               ▲ 写入
                               │
┌──────────────────────────────┴───────────────────────────────────────────┐
│                         sync-engine                                      │
│  (data-storage/sync-engine/)                                             │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐     │
│  │  SyncManager                                                     │     │
│  │                                                                  │     │
│  │  registerSource('OKX', factory)                                  │     │
│  │  registerSource('TICKFLOW', factory)                             │     │
│  │  registerSource('FUTURE', factory)  (未来)                        │     │
│  │                                                                  │     │
│  │  run() → 遍历 sources → fetchSymbols → fetchKlines → 写入 DB    │     │
│  └────────────────────────┬────────────────────────────────────────┘     │
│                           │                                              │
│          ┌────────────────┼────────────────┐                             │
│          │                │                │                             │
│  ┌───────▼───────┐ ┌──────▼───────┐ ┌─────▼────────┐                    │
│  │ SyncSource    │ │ SyncSource    │ │ SyncSource   │                    │
│  │ 接口 (base.ts)│ │              │ │              │                    │
│  └───────┬───────┘ └──────┬───────┘ └──────┬───────┘                    │
│          │                │                │                             │
│  ┌───────▼───────┐ ┌──────▼───────┐ ┌─────▼────────┐                    │
│  │ OkxAdapter    │ │TickflowAdapt │ │FutureAdapter │                    │
│  │               │ │              │ │              │                    │
│  │ - client.ts   │ │ - client.ts  │ │ - client.ts  │                    │
│  │   (HTTP 直连) │ │   (HTTP 直连)│ │   (HTTP 直连)│                    │
│  │ - mappers.ts  │ │ - mappers.ts │ │ - mappers.ts │                    │
│  │ - types.ts    │ │ - types.ts   │ │ - types.ts   │                    │
│  │               │ │              │ │              │                    │
│  │ 输出统一格式   │ │ 输出统一格式  │ │ 输出统一格式  │                    │
│  │ CryptoRawRow  │ │ ARawRow      │ │ RawKlineRow  │                    │
│  └───────┬───────┘ └──────┬───────┘ └──────┬───────┘                    │
│          │                │                │                             │
│          └────────────────┼────────────────┘                             │
│                           │                                              │
│                    ┌──────▼───────┐                                      │
│                    │ DuckDBWriter │                                      │
│                    │ (sink/)      │                                      │
│                    │              │                                      │
│                    │ insertCrypto │                                      │
│                    │ insertAStock │                                      │
│                    │ insertFuture │  (未来)                              │
│                    └──────────────┘                                      │
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.3 职责矩阵

| 组件 | 位置 | 职责 | 是否调用 HTTP | 面向谁 |
|------|------|------|-------------|--------|
| `OkxAdapter` | `data-storage/sync-engine/sources/okx/` | 从 OKX API 拉取数据，映射为 `CryptoRawRow` | 是 | SyncManager |
| `TickFlowAdapter` | `data-storage/sync-engine/sources/tickflow/` | 从 TickFlow API 拉取数据，映射为 `ARawRow` | 是 | SyncManager |
| `FutureAdapter` | `data-storage/sync-engine/sources/future/` (未来) | 从 Future API 拉取数据，映射为统一行格式 | 是 | SyncManager |
| `SyncManager` | `data-storage/sync-engine/` | 编排同步流程：遍历 adapters → 拉取 → 写入 DB | 否 | CLI/定时任务 |
| `DuckDBWriter` | `data-storage/sync-engine/sink/` | 写入 DuckDB，schema 的唯一权威定义 | 否 | SyncManager |
| `LocalDataStore` | `market-interface/data/src/local-store.ts` | 从 DuckDB 读取数据，返回消费者友好格式 | 否 | Consumer |
| ~~`DataSourcePlugin`~~ | ~~移除~~ | ~~数据源格式统一（已被 DuckDB schema 取代）~~ | — | — |
| ~~`OkxPlugin`~~ | ~~移除~~ | ~~被 OkxAdapter 取代~~ | — | — |
| ~~`TickFlowPlugin`~~ | ~~移除~~ | ~~被 TickFlowAdapter 取代~~ | — | — |
| ~~`LocalDataSourcePlugin`~~ | ~~移除~~ | ~~被 LocalDataStore 取代~~ | — | — |

### 3.4 数据格式链

```
OkxAdapter.fetchKlines() ──► CryptoRawRow ──► DuckDBWriter.insertCrypto()
                                                      │
                                                      ▼
                                                DuckDB (kline_crypto)
                                                      │
                                                      ▼
                                          LocalDataStore.query()
                                                      │
                                                      ▼
                                            MarketDataEvent[]
                                            (给消费者的统一格式)
```

### 3.5 SyncSource 插件接口（增强版）

```typescript
// data-storage/sync-engine/src/sources/base.ts

interface SyncSource {
  /** 交易所标识，如 'OKX', 'TICKFLOW' */
  readonly exchange: string
  /** 市场类型，用于路由到正确的 DuckDB 表 */
  readonly kind: 'crypto' | 'a-stock'

  /** 建立连接 */
  connect(config: Record<string, unknown>): Promise<void>

  /** 获取所有可同步标的 */
  fetchSymbols(): Promise<string[]>

  /** 拉取 K 线数据 */
  fetchKlines(
    symbol: string,
    interval: string,
    from: number,   // Unix ms
    to: number,     // Unix ms
  ): Promise<RawKlineRow[]>

  /** 断开连接 */
  disconnect(): Promise<void>
}
```

### 3.6 SyncSource 适配器示例

```typescript
// data-storage/sync-engine/src/sources/okx/okx-adapter.ts

import { OkxHttpClient } from './client'
import { okxCandlesToRows } from './mappers'
import type { SyncSource, CryptoRawRow } from '../base'

export class OkxAdapter implements SyncSource {
  readonly exchange = 'OKX'
  readonly kind = 'crypto' as const
  private client: OkxHttpClient

  constructor(config: OkxClientConfig) {
    this.client = new OkxHttpClient(config) // 直连 HTTP，不经过任何 DataSourcePlugin
  }

  async connect(): Promise<void> { /* 无需额外连接 */ }

  async fetchSymbols(): Promise<string[]> {
    const instruments = await this.client.getInstruments()
    return instruments.map(i => i.instId)
  }

  async fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<CryptoRawRow[]> {
    const raw = await this.client.getCandles({
      instId: symbol,
      bar: intervalToOkxBar(interval),
      after: to,
      before: from,
    })
    return okxCandlesToRows(raw, interval)  // 直接到统一行格式，无中间 DataSourcePlugin
  }

  async disconnect(): Promise<void> {
    this.client.close()
  }
}
```

### 3.7 LocalDataStore 接口设计

```typescript
// market-interface/data/src/local-store.ts

export interface QueryOptions {
  symbol: string         // 'OKX:BTC-USDT' 或 'TICKFLOW:600519'
  interval: Interval
  from: number           // Unix ms
  to: number             // Unix ms
}

export interface SyncStatus {
  exchange: string
  symbol: string
  interval: string
  lastSync: number       // Unix ms
  rowCount: number
}

export class LocalDataStore {
  constructor(private dbPath: string)

  /** 查询单个标的的 K 线数据 */
  async query(options: QueryOptions): Promise<MarketDataEvent[]>
  /** 自动识别 symbol 前缀路由到 kline_crypto 或 kline_a 表 */

  /** 批量查询 */
  async batch(queries: QueryOptions[]): Promise<MarketDataEvent[][]>

  /** 获取可用标的列表 */
  async getAvailableSymbols(filter?: {
    source?: string
    kind?: 'crypto' | 'a-stock'
  }): Promise<SymbolDescriptor[]>

  /** 查询同步状态 */
  async getSyncStatus(): Promise<SyncStatus[]>

  /** 断开连接 */
  close(): void
}
```

### 3.8 实时数据路径的定位

`DataSourcePlugin.subscribe()` 和 `unsubscribe()` 被移除，原因是：

1. **三个实现全是 `throw Error`**——OkxPlugin、TickFlowPlugin、LocalDataSourcePlugin 的 `subscribe()` 从未真正工作过，移除它不丢失任何功能
2. **实时行情不应走 DataSourcePlugin 接口**——那是历史查询路径，实时数据在连接模式、延迟要求、数据量级上与历史查询差异巨大，共用同一个接口本身就是错误抽象

本重构清空历史查询路径，让实时数据未来走独立通道：

```
实时路径（未来，不在本重构范围）:
  ws-subscription (Rust 独立进程) → NATS 消息总线 → Scanner / Trading Engine

历史路径（本重构范围）:
  sync-engine → DuckDB → LocalDataStore → Scanner / 回测
```

实时行情子系统建设详见 `architecture-overview.md` §4.3 状态恢复与容错，以及 `market-interface/ws-subscription/`（当前 `📋 待建设`）。消费者通过 NATS topic 订阅实时行情，不经过本重构涉及的任何组件。

### 3.9 Scanner 远程回退能力的设计决策

重构前，scanner 在本地数据源不可用时可以回退到远程 API：

```typescript
// index.ts
await registerScannerRoutes(app, plugins['local'] ?? plugins['tickflow'])
```

重构后 scanner 只能从 DuckDB 读取。这是**刻意的职责边界清晰化**：

| 设计原则 | 说明 |
|---------|------|
| **Scanner 不应知道数据怎么来** | Scanner 的职责是"分析已有数据"，获取数据是 sync-engine 的职责 |
| **sync-engine 是数据入口的唯一权威** | 不应有第二条远程数据通路——那正是本重构要消除的反向依赖 |
| **防御措施** | `LocalDataStore` 启动时检测 DuckDB 是否存在、表是否为空；若为空，返回明确错误 `"数据库尚未同步，请先运行 sync-engine"`，Scanner 据此向用户展示可操作提示 |

如果未来需要"紧急情况下直接查远程 API 扫描"的能力，应在 `LocalDataStore` 上层做独立的 `HybridDataStore` 包装，而不是把远程能力塞回 scanner——这属于未来优化，不纳入本次重构。

---

## 4. 重构计划

### 4.1 步骤一：新建 LocalDataStore（并行，不破坏现有代码）

**目标**：在 `market-interface/data/` 中新增 `LocalDataStore`，保留现有 `LocalDataSourcePlugin`。

- 在 `market-interface/data/src/local-store.ts` 新建 `LocalDataStore` 类
- 将 `plugins/local/src/db.ts` 的 `LocalDb` 逻辑吸收进来
- `LocalDataStore.query()` 返回 `MarketDataEvent[]`，兼容现有消费者
- 导出 `LocalDataStore`，更新 `market-interface/data/src/index.ts`

### 4.2 步骤二：迁移 scanner 消费者到 LocalDataStore

**目标**：让消费者同时支持新旧两套接口，验证新接口的正确性。

- 修改 `strategy-signal/scanner/server/index.ts`：
  ```
  旧: new LocalDataSourcePlugin(dbPath)  → 塞进 plugins 映射表
  新: new LocalDataStore(dbPath)         → 直接注入 scanner service
  ```
- 修改 `scanner-routes.ts` 和 `scanner-all-routes.ts`，使其接受 `LocalDataStore` 而非 `DataSourcePlugin`。具体变更模式：

```diff
// scanner-routes.ts —— 函数签名变更
- import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
+ import type { LocalDataStore } from '@hon/trading-agents/market-data'

- export async function registerScannerRoutes(
-   app: FastifyInstance,
-   plugin: DataSourcePlugin,
- ): Promise<void>
+ export async function registerScannerRoutes(
+   app: FastifyInstance,
+   store: LocalDataStore,
+ ): Promise<void>

// 内部调用变更
- const events = await plugin.fetchHistorical({
-   type: 'candle',
-   symbol,
-   interval: request.interval as Interval,
-   from: request.from,
-   to: request.to,
- })
+ const events = await store.query({
+   symbol,
+   interval: request.interval,
+   from: request.from,
+   to: request.to,
+ })
```

```diff
// scanner-all-routes.ts —— 参数变更
- export async function registerScannerAllRoutes(
-   app: FastifyInstance,
-   plugins: Record<string, DataSourcePlugin>,
- ): Promise<void>
+ export async function registerScannerAllRoutes(
+   app: FastifyInstance,
+   store: LocalDataStore,
+ ): Promise<void>

- const plugin = resolvePlugin(plugins, source)  // 函数可删除
+ // 不再需要 source → plugin 映射，直接使用 store
```

```diff
// index.ts —— 简化 plugin 管理
- const plugins: Record<string, DataSourcePlugin> = {}
- if (process.env.USE_LOCAL_DATA) {
-   const p = new LocalDataSourcePlugin(...)
-   await p.connect({})
-   plugins[p.id] = p
- }
- await registerScannerRoutes(app, plugins['local'] ?? plugins['tickflow'])
- await registerScannerAllRoutes(app, plugins)
+ const store = new LocalDataStore(
+   process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db'
+ )
+ await registerScannerRoutes(app, store)
+ await registerScannerAllRoutes(app, store)
```

- `scanner-service.ts`：`performScan(plugin: DataSourcePlugin, ...)` → `performScan(store: LocalDataStore, ...)`，移除 `fetchWithRetry`（本地读取不需要重试逻辑）
- 全部测试通过后，此步骤完成

### 4.3 步骤三：迁移 sync-engine adapter 到独立实现

**目标**：让 `OkxSource` / `TickFlowSource` 不再依赖 `OkxPlugin` / `TickFlowPlugin`。

- 在 `data-storage/sync-engine/src/sources/` 下创建 `okx/` 和 `tickflow/` 目录
- 从 `market-interface/plugins/okx/src/` 搬运 `client.ts`、`mappers.ts`、`types.ts`
- 创建 `OkxAdapter`（implements `SyncSource`），替代 `OkxSource`
- 同理创建 `TickFlowAdapter`
- 修改 `cli.ts`：注册新 adapter，取消注册旧 source。**代理支持迁移**：当前 `cli.ts` 通过 `createProxyFetch()`（~180 行代码）为 OKX API 提供每请求新建 TCP → CONNECT → TLS 的代理链路，通过 `OkxSource.config.fetchFn` → `OkxPlugin.config.fetchFn` → `OkxClient(fetchFn)` 三层传递。重构方案：
  1. 将 `cli.ts` 中的 `createProxyFetch()` / `doProxyFetch()` 提取为独立文件 `data-storage/sync-engine/src/sources/okx/proxy.ts`
  2. `OkxAdapter` 构造函数接受 `OkxClientConfig`（其中包含 `fetchFn?: typeof fetch`），直传 `OkxClient`——去掉中间两层透传
  3. `cli.ts` 注册代码变为：

     ```typescript
     import { createProxyFetch } from './sources/okx/proxy'

     SyncManager.registerSource('OKX', () => new OkxAdapter({
       apiKey: process.env.OKX_API_KEY,
       // ...
       fetchFn: proxyUrl ? createProxyFetch(proxyUrl) : undefined,
     }))
     ```
- `SyncManager` 无需修改：`SyncSource` 接口和 `factories` 注册机制已就绪，仅替换工厂函数中的实现类

### 4.4 步骤四：移除旧代码

**目标**：清理不再使用的 DataSourcePlugin 及相关代码。

- 移除 `market-interface/data/src/plugin.ts`（DataSourcePlugin 接口）
- 移除 `market-interface/data/src/registry.ts`（注册中心）
- 移除 `market-interface/plugins/okx/`、`market-interface/plugins/tickflow/`、`market-interface/plugins/local/`
- 移除 `data-storage/sync-engine/src/source/okx-source.ts`、`tickflow-source.ts`
- 更新各 `package.json` 中的 workspace 依赖
- 更新 `architecture-overview.md` 中的目录结构描述

### 4.5 步骤五：schema 集中管理（可与步骤一并行）

**目标**：表结构定义从 `DuckDBWriter` 中提取为独立 schema 模块，`LocalDataStore` 引用同一份定义。

- 新建 `data-storage/sync-engine/src/sink/schema.ts` —— 表结构定义的唯一权威来源
  - 导出 `SCHEMA_SQL`（建表语句）
  - 导出字段名常量（如 `CRYPTO_COLUMNS`、`A_STOCK_COLUMNS`），供 `LocalDataStore` 构造查询时引用
  - 导出行类型接口（`CryptoKlineRow`、`AKlineRow`），消除 `db-writer.ts` 和 `local-plugin.ts` 中的类型重复
- `DuckDBWriter` 从此文件引用建表语句和行类型
- `LocalDataStore` 从此文件引用字段名和类型
- 新增表时只需改这一个文件

> **并行说明**：步骤五仅涉及 `sync-engine` 内部文件且不影响运行时行为（schema 提取为纯模块），可与步骤一同时进行。建议放入 Phase A 并行执行。

### 4.6 迁移顺序（并行优化版）

原方案为严格串行 1→2→3→4→5，但步骤一（新建 LocalDataStore）和步骤五（schema 集中管理）互不触碰，可并行。优化为四阶段：

```
Phase A（可并行）
  ├── Step 1: 新建 LocalDataStore        （无风险，纯新增）
  └── Step 5: Schema 集中管理              （纯模块提取，不影响运行时）
         │
         ▼
Phase B
  └── Step 2: Scanner 消费者迁移           （验证新接口，旧代码可用作回退）
         │
         ▼
Phase C
  └── Step 3: sync-engine adapter 独立实现  （验证新同步链路，旧 adapter 可保留对比）
         │
         ▼
Phase D
  └── Step 4: 移除旧代码                    （确认新旧链路一致后清理）
```

### 4.7 测试策略

遵循 TDD 流程：每个 Step 先写/改测试，再改实现。

| Phase | Step | 测试文件 | 操作 |
|-------|------|---------|------|
| A | 1 | 新增 `test/local-store.test.ts` | 验证 `query()` 按 symbol 前缀路由、`batch()` 并发正确性、`getAvailableSymbols()` 过滤、`getSyncStatus()` 空/非空 DB 行为、空 DB 时的错误提示 |
| A | 5 | 新增 `test/schema.test.ts` | 验证导出字段名与建表 SQL 列名一致、`DuckDBWriter` 和 `LocalDataStore` 引用同一份 schema |
| B | 2 | 修改 scanner 集成测试 | mock `DataSourcePlugin` → mock `LocalDataStore`；验证 `performScan`/`performScanStreamed` 参数类型变更后行为不变 |
| C | 3 | `okx-source.test.ts` → `okx-adapter.test.ts` | 重写，mock `OkxPlugin` → mock `OkxClient`（更简单）；验证直接映射链 `OkxClient → CryptoRawRow` 无中间格式 |
| C | 3 | `tickflow-source.test.ts` → `tickflow-adapter.test.ts` | 同上，验证 `TickFlowClient → ARawRow` 直接映射 |
| C | 3 | `sync-manager-auto.test.ts` | 几乎不变——仅更新工厂注册的类名，验证 `SyncSource` 接口兼容性 |
| C | 3 | `sync-manager.test.ts` | 同上，验证 `SyncManager` 与新 adapter 的集成 |
| D | 4 | 删除旧测试 | 移除 `registry.test.ts`；评估 `reconnection.test.ts`、`retry.test.ts` 是否仍被引用 |

**原则**：
- 每个 Phase 完成后运行全量测试，确认无回归
- Phase C 完成后，`db-writer.test.ts` 因 schema 已提取到 `schema.ts`，需验证引用路径更新后测试仍通过

---

## 5. 影响范围

### 直接改动的包

| 包 | 改动类型 |
|---|---------|
| `@hon/trading-agents/market-data` | 新增 `LocalDataStore`，移除 `DataSourcePlugin` / `Registry` |
| `@hon/trading-agents/market-data-okx-plugin` | 移除（代码迁至 `sync-engine/sources/okx/`） |
| `@hon/trading-agents/market-data-tickflow-plugin` | 移除（代码迁至 `sync-engine/sources/tickflow/`） |
| `@hon/trading-agents/market-data-local` | 移除（逻辑吸收进 `LocalDataStore`） |
| `@hon/trading-agents/market-data-sync` | 新增 adapter + proxy.ts + schema.ts，移除旧 source，schema 集中化 |

### 消费者需要修改的地方

| 消费者 | 改动 |
|--------|------|
| `strategy-signal/scanner/server/index.ts` | 不再构建 plugins 映射表，直接 `new LocalDataStore(dbPath)` |
| `strategy-signal/scanner/server/scanner-all-routes.ts` | `plugins: Record<string, DataSourcePlugin>` → `store: LocalDataStore`，移除 `resolvePlugin` |
| `strategy-signal/scanner/server/scanner-routes.ts` | 同上 |
| `strategy-signal/scanner/server/scanner-service.ts` | `performScan(plugin, ...)` → `performScan(store, ...)`，移除 `fetchWithRetry` |
| 回测模块（未来） | 直接使用 `LocalDataStore`，不再需要 `DataSourcePlugin` |

### 测试文件影响

| 测试文件 | 操作 | 说明 |
|---------|------|------|
| `market-interface/data/src/registry.test.ts` | ✂️ 删除 | Registry 类被移除 |
| `market-interface/data/src/reconnection.test.ts` | 🔍 评估 | 检查是否仅服务 `DataSourcePlugin` |
| `market-interface/data/src/retry.test.ts` | 🔍 评估 | 同上 |
| `market-interface/data/test/local-store.test.ts` | 🆕 新增 | 验证 `LocalDataStore` 全功能 |
| `sync-engine/test/okx-source.test.ts` | ✏️ 重写为 `okx-adapter.test.ts` | mock `OkxPlugin` → mock `OkxClient` |
| `sync-engine/test/tickflow-source.test.ts` | ✏️ 重写为 `tickflow-adapter.test.ts` | 同上 |
| `sync-engine/test/sync-manager-auto.test.ts` | ✏️ 更新 factory 注册 | 类名从 `OkxSource` → `OkxAdapter` |
| `sync-engine/test/sync-manager.test.ts` | ✏️ 更新 factory 注册 | 同上 |
| `sync-engine/test/db-writer.test.ts` | ✏️ 更新引用路径 | `SCHEMA_SQL` 来源改为 `../sink/schema` |
| `sync-engine/test/schema.test.ts` | 🆕 新增 | 验证字段名/建表语句一致性 |

---

## 6. 与现有架构文档的关系

本重构完成后需同步更新：

- `architecture-overview.md`：
  - 移除 `market-interface/plugins/` 目录描述
  - `market-interface/data/` 的描述改为聚焦 `LocalDataStore`
  - `data-storage/sync-engine/` 的描述增加 `sources/` 子目录
  - 依赖规则图中移除 `DataSourcePlugin`
- `market-interface--data/spec.md`：
  - 改为 `LocalDataStore` 的接口规范
- `data-storage--sync-engine--auto-sync/spec.md`：
  - 适配器改为 `OkxAdapter` / `TickFlowAdapter`
