# ADR-001：选择 DuckDB 作为本地分析型数据库

> **状态**：已取代（见 ADR-004） | **日期**：2026-06-06 | **决策者**：CTO | **被取代**：ADR-004

---

## 背景

项目需要一个本地持久化存储来保存从多个数据源（Okx、TickFlow、pytdx）同步的 K 线历史数据，供 Scanner 扫描和未来回测引擎查询。数据特点：时序为主、写入批量追加、查询以 OLAP 为主（时间范围过滤、聚合计算）。

## 决策

使用 DuckDB 作为本地分析型数据库。

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| SQLite | 生态成熟、零配置、嵌入式 | OLAP 查询无列式加速，时间序列聚合慢 |
| **DuckDB（采用）** | 列式存储、OLAP 查询快（>10x SQLite）、嵌入式、零配置 | 社区较新（2024 年才稳定），大版本文件格式不向后兼容 |
| PostgreSQL | 功能完整、OLAP + OLTP 兼顾 | 需要独立进程，部署重，不适合嵌入式场景 |

## 影响范围

- `src/data-storage/local-db/` — DuckDB 连接管理、表操作
- `src/data-storage/sync-engine/` — `DuckDBWriter` 批量写入
- `src/market-interface/data/` — `LocalDataStore` 查询层

## 相关领域

- [数据管道](../INDEX.md#领域数据管道-data-pipeline)
- [行情数据](../INDEX.md#领域行情数据-market-data)

## 后果

- ✅ Scanner 时间范围查询性能从分钟级降到秒级（列式扫描 + 向量化执行）
- ✅ 零运维成本（嵌入式进程内运行，无独立服务）
- ⚠️ DuckDB 大版本升级时 `.duckdb` 文件可能需重建（需制定数据迁移策略）
- ⚠️ 写入并发限制（单写入者模型），多数据源并行同步时需排队
