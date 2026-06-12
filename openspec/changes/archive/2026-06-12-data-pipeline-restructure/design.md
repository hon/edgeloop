## Context

当前数据管道有三层冗余架构：

1. **DataSourcePlugin（market-interface/data/）**：消费者统一接口，定义 `fetchHistorical`/`subscribe` 等方法
2. **Plugin 实现（market-interface/plugins/okx|tickflow|local/）**：各自实现 DataSourcePlugin
3. **sync-engine（data-storage/sync-engine/）**：OkxSource/TickFlowSource 包装 Plugin，拆包再打包

问题本质：sync-engine 写入 DuckDB 时已统一 schema，DataSourcePlugin 失去了格式抹平的原始价值，同时 sync-engine 反向依赖 consumer-side 插件造成架构循环。

本重构详见 `openspec/specs/global/data-pipeline-restructure.md` v1.1。

## Goals / Non-Goals

**Goals:**
- 消除 `DataSourcePlugin` 冗余抽象层
- 消除 sync-engine → plugins 反向依赖
- 建立清晰单向数据流：sync-engine → DuckDB → LocalDataStore → Consumer
- 将 OKX/TickFlow HTTP 客户端集中到 sync-engine/sources/ 下
- DuckDB schema 定义集中管理（DuckDBWriter 和 LocalDataStore 共享同一份定义）
- 实时数据路径与历史查询路径彻底分离（subscribe/unsubscribe 已是空实现，直接删除）

**Non-Goals:**
- 不实现实时行情 websocket 通道（未来独立路径，见 architecture-overview §4.3）
- 不实现 Scanner 的远程回退能力（`HybridDataStore` 属于未来优化）
- 不修改 DuckDB 表结构（仅提取 schema 定义，不改字段）

## Decisions

### 1. LocalDataStore 作为消费者唯一数据入口

**决策**: Scanner 不再通过 `DataSourcePlugin` 多态接口访问数据，直接依赖 `LocalDataStore`。

**理由**: 
- Scanner 只需查询 DuckDB → 返回 `MarketDataEvent[]`，不需要远程 API 回退
- 消除 `plugins` 映射表、`resolvePlugin`、`fetchWithRetry` 等代码
- 职责更清晰：Scanner 分析数据，sync-engine 提供数据，中间无抽象泄漏

### 2. SyncSource 适配器直接调用 HTTP 客户端

**决策**: `OkxAdapter`/`TickFlowAdapter` 内部直接实例化 `OkxClient`/`TickFlowClient`，不再经过 `OkxPlugin`/`TickFlowPlugin`。

**理由**:
- 消除 `RawRow → MarketDataEvent → RawRow` 的无意义打包拆包
- `SyncSource.fetchKlines()` 直接返回 `CryptoRawRow[]`/`ARawRow[]`，中间链路最短
- OkxClient 代码（~567 行，含代理隧道/keep-alive/重试）完整保留，仅搬迁目录

### 3. 代理 fetch 提取为独立模块

**决策**: `cli.ts` 中的 `createProxyFetch()`/`doProxyFetch()`（~180 行）提取为 `sources/okx/proxy.ts`。

**理由**:
- cli.ts 当前混合了代理逻辑、Source 注册、CLI 参数解析等职责
- proxy.ts 独立后可被测试、复用于未来其他代理场景
- cli.ts 注册代码简化为 `new OkxAdapter({ fetchFn: createProxyFetch(proxyUrl) })`

### 4. Schema 集中管理为 schema.ts

**决策**: 从 `DuckDBWriter` 提取 `SCHEMA_SQL`、`CryptoKlineRow`、`AKlineRow` 类型到 `sink/schema.ts`。

**理由**:
- 当前 LocalDataSourcePlugin 硬编码了字段名和 SQL，与 DuckDBWriter 的列定义无关联
- 集中后新增表只需改一个文件，LocalDataStore 通过字段常量构造 SQL，消除硬编码

### 5. 迁移顺序：四阶段并行优化

**决策**: Phase A（Step 1 + Step 5 并行）→ Phase B（Step 2）→ Phase C（Step 3）→ Phase D（Step 4）。

**理由**: Step 1（新建 LocalDataStore）和 Step 5（schema 提取）互不触碰且无运行时影响，可并行执行以缩短总周期。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| **Scanner 失去远程回退能力**: 重构后只能查 DuckDB | `LocalDataStore` 启动时检测 DB 完整性，若为空返回明确错误 `"数据库尚未同步，请先运行 sync-engine"`；未来可在上层做 `HybridDataStore` |
| **三个 plugin 包完全删除具破坏性**: 其他未来消费者可能依赖导入路径 | 本重构期间同步更新所有已知消费者（Scanner 是当前唯一消费者）；破坏性变更在提案中明确标注 **BREAKING** |
| **OkxAdapter 代理逻辑迁移出错**: 代理路径（每请求新建 TCP → CONNECT → TLS）在 cli.ts 和 OkxClient 中各有实现，可能混淆 | cli.ts 的 per-request proxy 提取为 proxy.ts，OkxClient 的 keep-alive proxy 保留在 client.ts 不动 —— 两套代理策略独立，不混合 |
