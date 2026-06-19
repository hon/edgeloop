# ADR-004：迁移至 PostgreSQL + TimescaleDB 作为统一数据存储

> **状态**：已接受 | **日期**：2026-06-19 | **决策者**：CTO | **取代**：ADR-001 | **相关文档**：[迁移设计](../../openspec/specs/global/postgresql-timescaledb-migration.md)

---

## 背景

ADR-001 选择 DuckDB 作为本地分析型数据库。经过 2 周实际运行，暴露出以下问题：

| 问题 | 影响 | 出现时间 |
|------|------|---------|
| **多进程并发冲突** | sync-engine (CLI)、scanner (Fastify)、orchestrator (Fastify) 共享同一 `.duckdb` 文件。已知事故：pause/resume 竞态导致索引损坏（lesson-012）。DuckDB 单写入者模型无法从根本上解决 | 2026-06 中旬 |
| **实时行情写入** | ws-subscription（Rust 独立进程）即将建设。DuckDB 不适合高频流式逐条写入 | 即将需要 |
| **长期架构演进** | 回测引擎、交易记录、交易打分等服务均需数据库访问。C/S 架构比嵌入式文件共享更适合多服务场景 | 长期 |
| **功能覆盖** | DuckDB 在并发、流式写入、自动分区、连续聚合等方面存在固有限制 | 确定性 |

## 决策

**替换 DuckDB 为 PostgreSQL 17 + TimescaleDB 扩展**，作为统一数据存储。

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| DuckDB（保持现状） | 嵌入式、零运维、已集成 | 多进程冲突无法解决、不适合流式写入 |
| **PostgreSQL + TimescaleDB（采用）** | 完整 MVCC 解决并发、Hypertable 自动分区、Continuous Aggregate、C/S 架构天然适合多服务 | 需要独立进程（Docker 管理）、开发环境依赖 Docker |
| ClickHouse | OLAP 极致性能、列式存储 | 运维复杂度高、Go 生态为主、与 Node.js 集成不如 PG 成熟 |
| 仅 PostgreSQL | 功能完整 | 缺少时序自动分区和连续聚合，需手动管理 |

## 迁移策略

分四阶段渐进式迁移，每阶段可独立验证和回退：

| 阶段 | 内容 | 回退方式 |
|------|------|---------|
| **Phase 0** — Schema 预验证 | Docker 环境、建表 SQL、精度/性能基准测试 | 无影响 |
| **Phase 1** — PgWriter 写入端 | DbWriter 接口、PgWriter、DB_KIND 双写路由 | 设置 `DB_KIND=duckdb` |
| **Phase 2** — PgDataStore 读取端 | PgDataStore 查询层、Scanner/Orchestrator 适配 | 注入 LocalDataStore |
| **Phase 3** — 移除 DuckDB | 删除 DuckDBWriter/LocalDataStore、清理依赖、统一 PG | 恢复 DuckDB 依赖（`.duckdb` 保留 30 天） |

## 影响范围

| 模块 | 变更 |
|------|------|
| `src/data-storage/sync-engine/src/sink/` | +PgWriter, +types (DbWriter), -DuckDBWriter |
| `src/market-interface/data/src/` | +PgDataStore, -LocalDataStore |
| `src/strategy-signal/scanner/server/` | Scanner 入口 + routes 类型 → PgDataStore |
| `src/ai-orchestrator/server/` | Orchestrator 入口 + 健康检查 → PG |
| 基础设施 | +docker-compose.yml, +migrations/001-init.sql |

## 相关领域

- [数据管道](../INDEX.md#领域数据管道-data-pipeline)
- [行情数据](../INDEX.md#领域行情数据-market-data)
- [策略信号](../INDEX.md#领域策略信号-strategy-signal)

## 后果

### 正面

- ✅ 多进程并发问题彻底解决（PG 完整 MVCC）
- ✅ 批量写入性能提升 12.7x（30,000 rows/s vs DuckDB 逐行 2,376 rows/s）
- ✅ TimescaleDB Hypertable 自动按月/年分区，无需手动管理
- ✅ C/S 架构天然适配未来多服务（回测、交易记录、打分）
- ✅ JSONB 类型可覆盖半结构化数据，单库替代 NoSQL
- ✅ 开发环境 Docker Compose 一键启动，锁定版本

### 负面

- ⚠️ Docker 成为开发环境必需依赖
- ⚠️ 全表扫描性能弱于 DuckDB 列式存储（但索引范围查询 1.2x 可接受）
- ⚠️ TimescaleDB Hypertable 不支持事务回滚，测试需独立数据库
- ⚠️ 连接故障需独立处理（C/S 架构引入网络依赖）
