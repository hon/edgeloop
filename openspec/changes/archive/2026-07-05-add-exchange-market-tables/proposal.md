## Why

当前数据库中交易所和市场的概念仅以字符串字段形式散落在各张表中（`kline_crypto.exchange` 为自由文本、`stock_info.market` 为无约束字符串），没有统一的元信息管理。这导致：

- 无法约束合法值——任何字符串都能写进去，拼写错误不报错
- 交易时段（A 股盘/夜盘、crypto 24h）散落在代码逻辑中，新增市场需要改代码
- 手续费率硬编码或不存在，回测无法准确模拟
- 交易日历（A 股节假日）逻辑耦合在 sync-eligibility 中

建立交易所/市场/交易时段/日历表，将这些元信息从代码中解耦到数据库，为后续策略回测、同步调度、风控做数据基础。

## What Changes

- 新增 3 张数据库表：`exchanges`、`market_sessions`、`market_calendar`
- 向 `schema.ts` 追加建表 SQL 和列常量导出
- 向 `001-init.sql` 追加幂等建表 SQL
- 更新 `schema.test.ts` 以覆盖新表的列数校验

**不涉及**：
- 不修改现有 `kline_crypto`/`kline_a` 结构（暂不改外键）
- 不修改 `pg-writer.ts`（新表由后续的校准/编排层写入）
- 不修改 sync-engine 业务逻辑

## Capabilities

### New Capabilities

- `data-storage--market-exchange`：交易所/市场/交易时段/交易日历的数据库表结构规范

### Modified Capabilities

无 — 所有变更均为新增资产，不修改现有 spec 的要求。

## Impact

| 资产 | 影响 |
|------|------|
| `src/data-storage/sync-engine/src/sink/schema.ts` | 追加 `SCHEMA_SQL` 新表定义 + 导出列名常量 |
| `src/data-storage/sync-engine/migrations/001-init.sql` | 追加 3 条 `CREATE TABLE IF NOT EXISTS` |
| `src/data-storage/sync-engine/test/schema.test.ts` | 更新表数/列数断言 |
| `openspec/specs/data-storage--market-exchange/` | 新建 spec 目录 |
