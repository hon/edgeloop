# 数据管道重构实施任务

> 基于 design.md 四阶段并行优化方案，按 Phase A → B → C → D 顺序执行。

---

## 1. Phase A-1：新建 LocalDataStore（market-interface/data）

- [x] 1.1 在 `market-interface/data/src/` 新建 `local-store.ts`，实现 `LocalDataStore` 类
  - `constructor(dbPath: string)` — 初始化 DuckDB 连接（复用 `LocalDb` 逻辑）
  - `query(options: QueryOptions): Promise<MarketDataEvent[]>` — 按 symbol 前缀路由到 kline_crypto 或 kline_a 表
  - `batch(queries: QueryOptions[]): Promise<MarketDataEvent[][]>` — Promise.all 并发查询
  - `getAvailableSymbols(filter?): Promise<SymbolDescriptor[]>` — 从两表收集去重标的
  - `getSyncStatus(): Promise<SyncStatus[]>` — 查询 sync_state 表
  - `close(): void` — 释放 DB 连接
  - 空 DB 检测：DB 文件不存在或表为空时抛出操作提示错误
- [x] 1.2 新增 `test/local-store.test.ts`，覆盖：
  - `query()` 按 symbol 前缀路由（OKX: → kline_crypto, TICKFLOW: → kline_a）
  - `batch()` 并发正确性（多个 query 返回顺序一致）
  - `getAvailableSymbols()` 过滤（source/crypto/a-stock）
  - `getSyncStatus()` 空/非空 DB 行为
  - 空 DB 时的错误提示
- [x] 1.3 更新 `market-interface/data/src/index.ts`：导出 `LocalDataStore`、`QueryOptions`、`SyncStatus`
- [x] 1.4 运行 `pnpm --filter @hon/trading-agents/market-data test` 确认新测试通过

## 2. Phase A-2：Schema 集中管理（sync-engine/sink/）

- [x] 2.1 新建 `data-storage/sync-engine/src/sink/schema.ts`，提取以下内容：
  - `SCHEMA_SQL` — 四张表的建表 SQL（从 `db-writer.ts` 搬来）
  - `CRYPTO_COLUMNS` 常量数组 — kline_crypto 全部字段名（snake_case）
  - `A_STOCK_COLUMNS` 常量数组 — kline_a 全部字段名
  - `CryptoKlineRow` 接口（从 `db-writer.ts` 搬来）
  - `AKlineRow` 接口（从 `db-writer.ts` 搬来）
- [x] 2.2 修改 `db-writer.ts`：从 `./schema` 导入 `SCHEMA_SQL`、`CryptoKlineRow`、`AKlineRow`，删除自身定义
- [x] 2.3 新增 `test/schema.test.ts`：
  - 验证导出字段名与建表 SQL 列名一致性（每个 `XX_COLUMNS` 元素在 SCHEMA_SQL 的对应建表语句中能找到）
  - 验证 `DuckDBWriter.initialize()` 仍正常建表
- [x] 2.4 运行 `pnpm --filter @hon/trading-agents/market-data-sync test` 确认 schema 重构后测试通过

## 3. Phase B：Scanner 消费者迁移到 LocalDataStore

- [x] 3.1 修改 `scanner-service.ts`：
  - 参数 `plugin: DataSourcePlugin` → `store: LocalDataStore`
  - `performScan()` 内部用 `store.query({ symbol, interval, from, to })` 替代 `fetchWithRetry(plugin, ...)`
  - `performScanStreamed()` 同样变更
  - 删除 `fetchWithRetry`、`isNetworkError`、`RETRY_DELAY`、`MAX_RETRIES`、`API_DELAY`（本地读取无需这些）
  - 导入改为 `import type { LocalDataStore } from '@hon/trading-agents/market-data'`
- [x] 3.2 修改 `scanner-routes.ts`：
  - 参数 `plugin?: DataSourcePlugin` → `store?: LocalDataStore`
  - 错误消息 `"无可用数据源，请先连接插件"` → `"LocalDataStore 未初始化"`
- [x] 3.3 修改 `scanner-all-routes.ts`：
  - 参数 `plugins: Record<string, DataSourcePlugin>` → `store: LocalDataStore`
  - 删除 `resolvePlugin()` 函数
  - `plugin.availableSymbols()` → `store.getAvailableSymbols()`，不再需要 `source → plugin` 映射
  - SSE 路由同理
- [x] 3.4 修改 `index.ts`：
  - 删除 `TickFlowPlugin`、`OkxPlugin`、`LocalDataSourcePlugin` 的导入和实例化
  - 删除 `plugins` 映射表构建逻辑（~40 行）
  - 替换为 `const store = new LocalDataStore(process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db')`
  - `registerScannerRoutes(app, store)` 和 `registerScannerAllRoutes(app, store)` 直接传 store
- [x] 3.5 修改 Scanner 测试文件：
  - `scanner-service.test.ts`：mock `DataSourcePlugin` → mock `LocalDataStore`
  - `scanner-routes.test.ts`：参数类型变更
  - `scanner-all-routes.test.ts`：参数类型 `Record<string, DataSourcePlugin>` → `LocalDataStore`
  - `scanner.integration.test.ts`：更新 mock 类型
- [x] 3.6 运行 `pnpm --filter scanner test` 确认所有测试通过

## 4. Phase C：sync-engine Adapter 独立实现

### 4.1 OkxAdapter（sync-engine/src/sources/okx/）

- [ ] 4.1.1 创建目录 `data-storage/sync-engine/src/sources/okx/`
- [ ] 4.1.2 从 `market-interface/plugins/okx/src/` 搬运 `client.ts` → `sources/okx/client.ts`（完整保留，含 ~567 行代理隧道/keep-alive/重试逻辑）
- [ ] 4.1.3 从 `market-interface/plugins/okx/src/` 搬运 `types.ts` → `sources/okx/types.ts`
- [ ] 4.1.4 从 `market-interface/plugins/okx/src/` 搬运 `mappers.ts` → `sources/okx/mappers.ts`，修改 mapper 输出为 `CryptoRawRow`：
  - 新增 `okxCandlesToRows(rows: string[][], interval: string): CryptoRawRow[]`
  - 取代 `okxCandlesToCandles`（不再输出 Candle）
- [ ] 4.1.5 新建 `sources/okx/okx-adapter.ts`，实现 `SyncSource`：
  ```typescript
  export class OkxAdapter implements SyncSource {
    readonly exchange = 'OKX'
    readonly kind = 'crypto' as const
    private client: OkxClient

    constructor(config: OkxClientConfig) {
      this.client = new OkxClient(config)
    }

    async connect(_config: Record<string, unknown>): Promise<void> { /* no-op */ }
    async fetchSymbols(): Promise<string[]> { /* client.getInstruments() */ }
    async fetchKlines(symbol, interval, from, to): Promise<CryptoRawRow[]> { /* client.getCandles() + mapper */ }
    async disconnect(): Promise<void> { this.client.close() }
  }
  ```
- [ ] 4.1.6 从 `cli.ts` 提取 `createProxyFetch()` / `doProxyFetch()` 到 `sources/okx/proxy.ts`，导出 `createProxyFetch(proxyUrl: string): typeof fetch`

### 4.2 TickFlowAdapter（sync-engine/src/sources/tickflow/）

- [ ] 4.2.1 创建目录 `data-storage/sync-engine/src/sources/tickflow/`
- [ ] 4.2.2 从 `market-interface/plugins/tickflow/src/` 搬运 `client.ts` → `sources/tickflow/client.ts`
- [ ] 4.2.3 从 `market-interface/plugins/tickflow/src/` 搬运 `types.ts` → `sources/tickflow/types.ts`
- [ ] 4.2.4 从 `market-interface/plugins/tickflow/src/` 搬运 `mappers.ts` → `sources/tickflow/mappers.ts`，修改 mapper 输出为 `ARawRow`：
  - 新增 `compactKlineToRows(data: CompactKlineData, interval: string): ARawRow[]`
  - 取代 `compactKlineToCandles`（不再输出 Candle）
- [ ] 4.2.5 新建 `sources/tickflow/tickflow-adapter.ts`，实现 `SyncSource`：
  ```typescript
  export class TickFlowAdapter implements SyncSource {
    readonly exchange = 'TICKFLOW'
    readonly kind = 'a-stock' as const
    private client: TickFlowClient

    constructor(config: TickFlowClientConfig) {
      this.client = new TickFlowClient(config)
    }

    async connect(_config: Record<string, unknown>): Promise<void> { /* no-op */ }
    async fetchSymbols(): Promise<string[]> { /* client.getExchangeInstruments(SH+SZ) */ }
    async fetchKlines(symbol, interval, from, to): Promise<ARawRow[]> { /* client.getKlines() + mapper */ }
    async disconnect(): Promise<void> { /* no-op */ }
  }
  ```

### 4.3 集成

- [ ] 4.3.1 修改 `cli.ts`：更新 Source 注册为 adapter
  ```typescript
  import { OkxAdapter } from './sources/okx/okx-adapter'
  import { TickFlowAdapter } from './sources/tickflow/tickflow-adapter'
  import { createProxyFetch } from './sources/okx/proxy'

  SyncManager.registerSource('OKX', () => new OkxAdapter({
    apiKey: process.env.OKX_API_KEY,
    secretKey: process.env.OKX_SECRET_KEY,
    passphrase: process.env.OKX_PASSPHRASE,
    fetchFn: proxyUrl ? createProxyFetch(proxyUrl) : undefined,
  }))
  SyncManager.registerSource('TICKFLOW', () => new TickFlowAdapter({
    apiKey: process.env.TICKFLOW_API_KEY,
  }))
  ```
  删除 `createProxyFetch` / `doProxyFetch` 函数体（已搬到 proxy.ts）
- [ ] 4.3.2 修改 `sync-engine/src/index.ts`：导出 `OkxAdapter` / `TickFlowAdapter`，移除 `OkxSource` / `TickFlowSource` 导出
- [ ] 4.3.3 更新测试文件：
  - `test/okx-source.test.ts` → 重写为 `test/okx-adapter.test.ts`：mock `OkxClient` 替代 mock `OkxPlugin`
  - `test/tickflow-source.test.ts` → 重写为 `test/tickflow-adapter.test.ts`
  - `test/sync-manager-auto.test.ts`：更新 factory 注册类名
  - `test/sync-manager.test.ts`：同上
  - `test/db-writer.test.ts`：更新 `SCHEMA_SQL` 引用路径（→ `../sink/schema`）
- [ ] 4.3.4 运行 `pnpm --filter @hon/trading-agents/market-data-sync test` 确认全部通过

## 5. Phase D：移除旧代码

- [x] 5.1 删除 `market-interface/plugins/okx/` 整个目录
- [x] 5.2 删除 `market-interface/plugins/tickflow/` 整个目录
- [x] 5.3 删除 `market-interface/plugins/local/` 整个目录
- [x] 5.4 删除 `market-interface/data/src/plugin.ts`（DataSourcePlugin 接口）
- [x] 5.5 删除 `market-interface/data/src/registry.ts`（Registry）
- [x] 5.6 删除 `market-interface/data/src/registry.test.ts`
- [x] 5.7 删除旧 source：`sync-engine/src/source/okx-source.ts`、`sync-engine/src/source/tickflow-source.ts`
- [x] 5.8 更新 `market-interface/data/src/index.ts`：移除 DataSourcePlugin / Registry / retry / reconnection 导出
- [ ] 5.9 更新根 `package.json` 或 `pnpm-workspace.yaml`：移除三个 plugin 包的 workspace 引用
- [x] 5.10 删除 `market-interface/data/src/reconnection.ts` / `reconnection.test.ts` / `retry.ts` / `retry.test.ts`（仅服务于 DataSourcePlugin）
- [x] 5.11 运行全量测试 `pnpm test` 确认无回归

## 6. 收尾

- [x] 6.1 更新 `openspec/specs/global/architecture-overview.md`：移除 plugins 目录描述，新增 LocalDataStore / adapter 说明
- [x] 6.2 更新 `market-interface/data/` 和 `sync-engine/` 的 `README.md`
- [x] 6.3 确认 `pnpm --filter scanner build` 构建通过
- [x] 6.4 确认 `pnpm --filter @hon/trading-agents/market-data-sync build` 构建通过

---

## 自检清单

- [ ] 所有 spec requirement 在 tasks 中有对应步骤
- [ ] 无 "// TODO" 或占位符留空
- [ ] Phase A 的两个 Step 已标注可并行
- [ ] 每个 Phase 结束有明确的验证条件
- [ ] 所有删除操作在 Phase D 集中执行（不在更早阶段破坏依赖）
