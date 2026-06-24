---
topic: "postgres-js-batch-parameter-limit"
gotcha: "postgres.js 的 `this.sql(values, ...columns)` 将每个对象的每个属性转为独立 SQL 参数。单次批量 INSERT 行数 × 列数 > 65534 时 PG 返回 `MAX_PARAMETERS_EXCEEDED`。数据源返回的批次越大越容易触发，必须主动按参数数分批写入。"
related_skills: []
domain: "data-pipeline"
lesson_number: 26
created: 2026-06-24
updated: 2026-06-24
---

# postgres.js 批量 INSERT 超过 PostgreSQL 参数上限

## 上下文

PYTDX 全量同步 A 股日线时，每个标的首次同步返回约 20 年（5000 根）日线。`syncSymbol()` 将全部行一次性传给 `PgWriter.insertAStock()`，后者通过 postgres.js 的 `this.sql(values, ...columns)` 组装多行 INSERT 查询。PostgreSQL 对单查询的参数数量有硬限制。

## 问题/现象

- 日志显示同步正常启动、数据获取成功，但写入时抛出 `MAX_PARAMETERS_EXCEEDED: Max number of parameters (65534) exceeded`
- 第一个标的失败后，所有后续标的的同步亦被阻塞
- 错误只在 PYTDX 的 1D 周期首次全量回填时出现（日线以下周期和历史较少的数据源不被触发）

## 根因

postgres.js 的 `this.sql(values, columns)` 语法将 `values` 数组展开为多行 VALUES 子句。**每个对象的每个属性值被转为一个独立的 SQL 参数**（`$1, $2, ..., $N`）。PostgreSQL 硬限制每个查询最多 **65534** 个参数。

具体触发路径：
1. `PytdxAdapter.fetchKlines()` 对 `1D` 周期设置 `count = 5000`（约 20 年），fetcher.py 按此 count 拉取数据
2. `syncSymbol()` 将 fetched 的全部行一次性传入 `this.db.insertAStock(aRows)`（sync-manager.ts:526）
3. `insertAStock()` 将 5000 行 × 14 列 = **70000** 个 SQL 参数发给 PG
4. PG 拒绝：`MAX_PARAMETERS_EXCEEDED`

## 解决方案

在 `PgWriter` 层添加通用的分批写入机制：

1. 定义常量 `MAX_PG_PARAMS = 30000`（留 50% 安全余量）
2. 实现泛型工具函数 `chunkRows<T>(rows, columnsPerRow)`：将行数组按 `floor(MAX_PG_PARAMS / columnsPerRow)` 分行
3. 全部 7 个 insert 方法（`insertCrypto`、`insertAStock`、`insertAdjustFactor`、`insertStockInfo`、`insertPytdxFinancial`、`insertPytdxXdxr`、`insertPytdxCategory`）在 INSERT 前先调用 `chunkRows()` 分批，逐批执行

关键数字：
- `insertAStock`：14 列 → 每批 ≤ 2142 行，5000 行分 3 批
- `insertCrypto`：15 列 → 每批 ≤ 2000 行
- 列数最少的表（`adjust_factor_a`、`pytdx_category`：4 列）→ 每批 ≤ 7500 行

## 经验教训

1. **postgres.js 的 `this.sql(values, ...columns)` 有隐式参数膨胀**——每个属性值 = 一个 PG 参数。单行列数多时（14+），5000 行即达上限。
2. **PG 的 65534 参数限制是硬约束**——非配置参数、不能修改。`ON CONFLICT DO NOTHING` 等子句不消耗参数，不需要额外计算。
3. **防御性写在写入层而非调用层**——在 `PgWriter` 内部分批，所有调用方自动受益。不应让每个 `syncSymbol`/`syncExchangeBatch` 的调用者感知此限制。
4. **此限制不仅影响 A 股**——任何 insertXxx 方法接收大量行都可能触发。Crypto 的列数更多（15 列），只是 OKX/TickFlow 的分页批次较小（100-200 行）未被触发。

## 验证

- 全部 250 个现有测试通过（含 `pg-writer.test.ts` 和 `pg-writer.integration.test.ts`）
- 手动计算：5000 行 × 14 列 = 70000 > 65534 → 分 3 批后每批 ≈ 1667 行 × 14 列 = 23338 参数 < 30000 安全线

## 关联

- [BUG-007](../bugs/pattern-index.md#bug-007postgres-js-多行-insert-超过-pg-参数上限)
- `src/data-storage/sync-engine/src/sink/pg-writer.ts` — `chunkRows()` + 7 个 insert 方法修改
