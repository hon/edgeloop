## 为什么

DuckDB 数据库的实际表结构与 `schema.ts` 代码定义不一致。`kline_a` 表的 `data_source` 列是在表创建后通过 `ALTER TABLE` 追加的（列位置在末尾而非 schema 中定义的第 2 列），且默认值为 `'PYTDX'` 而非代码中的 `'TICKFLOW'`。**更严重的是，`kline_a` 缺少 UNIQUE 约束**，导致 `INSERT OR IGNORE` 无法按 `data_source` 去重；`adjust_factor_a` 和 `stock_info` 表甚至完全缺少 `data_source` 列。

如果不修复，多数据源（TICKFLOW + PYTDX）写入时可能产生重复行，且数据库与代码定义的结构分歧会持续积累技术债务。

## 变更内容

- 新增数据库迁移机制：在 `schema.ts` 基础上生成增量 SQL 脚本，使已有数据库与代码定义对齐
- `kline_a` 表：补齐 `data_source` 列位置（代码层面已正确，数据库需重建或 ALTER）
- `kline_a` 表：添加 UNIQUE 约束 `(instrument_id, "interval", date_closed, adjust_flag, data_source)`
- `adjust_factor_a` 表：添加缺失的 `data_source` 列及 UNIQUE 约束
- `stock_info` 表：添加缺失的 `data_source` 列及复合主键
- `LocalDataStore.query()` 调用链：确保 A 股查询默认按 `data_source` 过滤，避免上游不传参时返回重复数据
- 更新测试：覆盖 `data_source` 字段和按源过滤的场景

## 能力

### 新能力
- `data-storage--sync-engine--db-migration`: 数据库迁移机制，在 `DuckDBWriter.initialize()` 中检测并执行增量 DDL，使已有数据库与 `schema.ts` 保持同步

### 修改的能力（无）
此次不修改现有 spec 级别的行为要求。`schema.ts` 中的定义已是正确状态，只是数据库落后于代码。

## 影响范围

- `src/data-storage/sync-engine/src/sink/schema.ts` — 数据库 schema 定义（无需修改，作为权威来源）
- `src/data-storage/sync-engine/src/sink/db-writer.ts` — 新增迁移逻辑
- `src/market-interface/data/src/local-store.ts` — 查询默认按 `data_source` 过滤
- `src/market-interface/data/src/local-store.test.ts` — 补充 mock 数据字段和测试用例
- `src/data-storage/sync-engine/test/db-writer.test.ts` — 迁移逻辑测试
- 数据库文件 `data/market-data-sync/kline.db` — 执行迁移后结构对齐
