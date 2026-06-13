## Why

当前 A 股数据仅依赖 TickFlow 单一数据源，存在两个问题：(1) 免费版限速严格，全量同步耗时过长；(2) 数据源与未来唯一的交易通道"招商证券"（底层为通达信行情）不一致，TickFlow 上的回测结果可能在实盘中失真。引入 pytdx 直连通达信行情服务器，作为与券商同源的备选数据源，并为后续更多信息服务商（同花顺、东方财富等）建立可扩展的多源数据架构。

## What Changes

- 新增 `PytdxAdapter` 实现 `SyncSource`，通过 Python 子进程调用 pytdx 获取 A 股 K 线 / 证券列表
- 引入**两层数据架构**：Layer 1 (Canonical) 标准化 K 线 OHLCV 供核心消费者使用；Layer 2 (Provider-Native) 保留各源独特数据（财务、除权、行业分类）
- 所有 Layer 1 表 (`kline_a`, `adjust_factor_a`, `stock_info`) 新增 `data_source` 列，使不同源的数据共存
- `ARawRow` 类型新增 `dataSource` 字段
- `LocalDataStore` 的 `QueryOptions` 新增可选 `dataSource` 过滤，路由逻辑从硬编码 `TICKFLOW` 扩展为交易所集合
- `schema.ts` 新增 Layer 2 建表 SQL (`pytdx_financial`, `pytdx_xdxr`, `pytdx_category`)

## Capabilities

### New Capabilities
- `data-storage--sync-engine--pytdx-source`: pytdx 数据源接入、两层数据架构（Canonical / Provider-Native）、PytdxAdapter 设计、Python 子进程通信协议、结构化错误类型体系

### Modified Capabilities
- `data-storage--sync-engine--schema-centralization`: `kline_a` / `adjust_factor_a` / `stock_info` 表新增 `data_source` 列与 UNIQUE 约束更新；`A_STOCK_COLUMNS` 常量追加字段；新增 Layer 2 建表 SQL
- `market-interface--local-data-store`: `QueryOptions` 新增可选 `dataSource`；`query()` 路由逻辑从硬编码 `TICKFLOW` 改为 `A_STOCK_EXCHANGES` 集合；`queryAKline()` SQL 支持 `data_source` 过滤；`getAvailableSymbols()` 支持按 source 过滤
- `data-storage--sync-engine--adapters`: TickFlowAdapter 的 mapper 补充 `dataSource: 'TICKFLOW'`；SyncManager 注册 `PYTDX` 源

## Impact

- **sync-engine**: `schema.ts` (建表 SQL + 常量更新), `base.ts` (ARawRow 类型扩展), `db-writer.ts` (写入列扩展), `cli.ts` (注册新源)
- **sync-engine/sources/tickflow**: `mappers.ts` (补充 dataSource 字段)
- **sync-engine/sources/pytdx** (新增): `pytdx-adapter.ts`, `mappers.ts`, `fetcher.py`, `types.ts`
- **market-interface/data**: `local-store.ts` (QueryOptions / 路由 / SQL 更新)
- **根目录**: `requirements.txt` (Python 依赖声明)
- **sync.config.json**: 新增 PYTDX 配置块
