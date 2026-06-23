---
status: deprecated
deprecated_at: 2026-06-23
deprecated_reason: "DataSourcePlugin→LocalDataStore 迁移过渡期文档，迁移已完成，内容已过时"
---

# 扫描实时进度展示规范 — 增量修改

> 代码位置：`src/services/scanner/`（原 `src/apps/scanner/`，2026-06-23 迁入 services/ 层）。本规范描述的行为契约不变。

## MODIFIED Requirements

### Requirement: scanner-service.ts — performScanStreamed 参数类型变更

`performScan()` 和 `performScanStreamed()` 的 `plugin` 参数 SHALL 从 `DataSourcePlugin` 改为 `LocalDataStore`。

```typescript
// 变更前
export async function performScan(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse>

// 变更后
import type { LocalDataStore } from '@hon/edgeloop/market-data'

export async function performScan(
  store: LocalDataStore,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse>
```

#### Scenario: performScan 使用 LocalDataStore 获取数据
- **WHEN** 调用 `performScan(store, { symbols, interval, from, to, rules })`
- **THEN** 内部调用 `store.query({ symbol, interval, from, to })` 而非 `plugin.fetchHistorical(...)`
- **AND** 返回的 `MarketDataEvent[]` 直接使用，无需额外处理
- **AND** 不再需要 `fetchWithRetry` 逻辑（本地读取无网络错误）

#### Scenario: performScanStreamed 使用 LocalDataStore
- **WHEN** 调用 `performScanStreamed(store, request, emitter)`
- **THEN** 每个 symbol 的内部数据获取使用 `store.query(...)` 替代 `fetchWithRetry(plugin, ...)`
- **AND** SSE emitter 的回调行为不变

### Requirement: scanner-all-routes.ts — 路由参数类型变更

`registerScannerAllRoutes()` 的 `plugins` 参数 SHALL 从 `Record<string, DataSourcePlugin>` 改为 `store: LocalDataStore`。

```typescript
// 变更前
export async function registerScannerAllRoutes(
  app: FastifyInstance,
  plugins: Record<string, DataSourcePlugin>,
): Promise<void>

// 变更后
import type { LocalDataStore } from '@hon/edgeloop/market-data'

export async function registerScannerAllRoutes(
  app: FastifyInstance,
  store: LocalDataStore,
): Promise<void>
```

#### Scenario: 路由使用 store 替代 plugins 映射
- **WHEN** POST `/api/scan-all` 请求到达
- **THEN** 不再通过 `resolvePlugin(plugins, source)` 查找数据源
- **AND** 直接使用 `store.getAvailableSymbols()` 获取标的列表
- **AND** 直接使用 `store.query(...)` 获取 K 线数据

#### Scenario: SSE 流式路由使用 store
- **WHEN** POST `/api/scan-all/stream` 请求到达
- **THEN** 使用 `store.getAvailableSymbols()` 获取标的列表
- **AND** 调用 `performScanStreamed(store, ...)` 执行扫描

### Requirement: scanner/index.ts — 插件初始化简化

Scanner 入口 SHALL 不再构建 `plugins: Record<string, DataSourcePlugin>` 映射表，改为直接实例化 `LocalDataStore`。

#### Scenario: 启动时直接创建 LocalDataStore
- **WHEN** Scanner 服务启动
- **THEN** 不再分别连接 TickFlowPlugin、OkxPlugin、LocalDataSourcePlugin
- **AND** 直接执行 `const store = new LocalDataStore(dbPath)`
- **AND** 调用 `registerScannerRoutes(app, store)` 和 `registerScannerAllRoutes(app, store)`
- **AND** 如果 DuckDB 为空，`getAvailableSymbols()` 返回空数组，路由返回适当错误

## REMOVED Requirements

### Requirement: 无可用数据源时返回 503
**Reason**: 路由不再依赖 `DataSourcePlugin`，不存在"未连接"状态。

**Migration**: 如果 DuckDB 为空，`getAvailableSymbols()` 返回空数组，scan-all 直接返回空结果（`{ matched: [] }`），或通过 `LocalDataStore` 的空 DB 检测抛出操作提示错误（"数据库尚未同步，请先运行 sync-engine"）。
