## Context

当前数据库 schema 中交易所和市场信息以无约束字符串散落在各表：

- `kline_crypto.exchange` — 自由文本，无 FK 约束
- `stock_info.market` — 自由文本，无 FK 约束
- 交易时段（A 股上下午盘、crypto 24h、节假日）耦合在 sync-eligibility 的代码逻辑中

本次变更为新增 3 张元信息表，将离散的元信息集中到数据库层，不做现有表的外键迁移（保留现有字段作为自由文本，后续阶段再归一化）。

## Goals / Non-Goals

**Goals:**
- 为交易所、交易时段、交易日历建立数据库表结构
- 建表 SQL 集中管理（`SCHEMA_SQL` + `001-init.sql`）
- 测试覆盖新表的列数校验

**Non-Goals:**
- 不修改 `kline_crypto`/`kline_a`/`stock_info` 现有结构以添加 FK
- 不修改 `pg-writer.ts` 或 `DbWriter` 接口
- 不修改 sync-engine 业务逻辑（sync-eligibility 等）
- 不实现数据写入逻辑或迁移脚本

## Decisions

### 1. 三表设计（而非单表或 JSONB）

**选择：** `exchanges` + `market_sessions` + `market_calendar` 三表分离

**理由：**
- `exchanges` — 交易所元信息（fee、时区、状态），每个交易所一行，fee 属交易所级别
- `market_sessions` — 交易时段（上下午盘/夜盘/24h），一个交易所可能有多个 session（1:N）
- `market_calendar` — 节假日日历，按 `market_type` 分区（crypto 不需要，stock 需要）

**备选方案：**
- 单表存 JSONB：查询不便、无类型约束、索引困难 → 否决
- 不做（保持当前无约束状态）：问题会随着策略回测和同步调度的引入而恶化 → 否决

### 2. 不创建 `markets` 独立表

`market_type` 作为 `exchanges` 的一个 `VARCHAR CHECK` 字段而非单独的表。因为当前只有 `'crypto'` 和 `'stock'` 两种类型，且不携带额外属性，不值得一张表。

### 3. 表名用复数（`exchanges`、`market_sessions`、`market_calendar`）

与现有表 `users`、`stock_info` 等保持一致风格。`calendar` 用单数因为它是整体概念。

### 4. 列命名风格

与现有 schema 一致：snake_case、`VARCHAR` 类型不加长度限制（PG 允许）、`TIMESTAMPTZ` 存 UTC。

### 5. 不添加 FK 到现有表

**理由：** 现有 `kline_crypto.exchange` 等字段已在大量数据中存在，加 FK 需要：
- 先建好 exchanges 行匹配现有数据
- 再执行 ALTER TABLE ADD CONSTRAINT

这超出了本次变更范围，留待后续归一化阶段处理。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 新表建好后无人写入，成为 dead schema | 明确标注本次只建表不写数据，后续阶段落地消费方（回测、同步调度） |
| 将来需要做 FK 迁移时，现有数据中的 exchange 字符串可能与新表不一致 | 保留现有字段不动，FK 作为可选约束逐步推进 |
| `market_sessions.days_mask` 的格式未统一 | 使用 `'MON-FRI'` / `'MON-SUN'` 等人类可读格式，不做 bitmask |

## Open Questions

- 无 — 设计已在前序讨论中收敛。
