# ADR-002：Canonical + Provider-Native 两层数据表设计

> **状态**：已接受 | **日期**：2026-06-13 | **决策者**：CTO | **相关 ADR**：ADR-001

---

## 背景

引入 pytdx 数据源后，需要存储适配器特有的数据（财务指标、除权除息、行业分类）。如果把这些字段塞进统一的 K 线表，会导致：字段爆炸（各源字段不同）、语义混乱（同名字段在不同源中含义不同）、查询复杂度上升。但核心消费者（Scanner、回测引擎）只需要标准化的 OHLCV 数据。

## 决策

采用两层设计：
- **Canonical 层**：`kline_a` 等表，统一 Schema（OHLCV + `data_source` 列区分来源），供核心消费者使用
- **Provider-Native 层**：`pytdx_financial`、`pytdx_xdxr` 等源专属表，保留各源的独特数据

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| 单一宽表 | 查询简单，JOIN 少 | 字段爆炸、语义混乱、新数据源需 ALTER TABLE |
| EAV 模式（键值对） | 极度灵活 | 查询复杂、性能差、类型安全丢失 |
| **两层设计（采用）** | Canonical 层稳定、Provider-Native 层灵活、消费者按需选择 | 跨层查询需 JOIN |

## 影响范围

- `src/data-storage/sync-engine/schema.ts` — Canonical 表定义、Provider-Native 建表 SQL
- `src/data-storage/sync-engine/sources/pytdx/` — pytdx 专属 mapper 和表结构
- `src/market-interface/data/local-store.ts` — `QueryOptions.dataSource` 过滤

## 相关领域

- [数据管道](../INDEX.md#领域数据管道-data-pipeline)
- [行情数据](../INDEX.md#领域行情数据-market-data)

## 后果

- ✅ 新增数据源只需加 Provider-Native 表和 mapper，Canonical 层不动
- ✅ 核心消费者（Scanner）查询路径简单：`SELECT * FROM kline_a WHERE data_source = ?`
- ⚠️ 如果某 Provider-Native 数据被核心消费链路需要，需先做 ETL 进入 Canonical 层
