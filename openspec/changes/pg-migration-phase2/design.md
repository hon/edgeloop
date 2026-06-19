## Context

Phase 1 完成写入端。Phase 2 实现读取端。关键差异：
- DuckDB: `$1` 位置参数 + `?` 占位符
- postgres.js: `${param}` 模板字符串

Scanner 和 Orchestrator 当前通过 `LocalDataStore` 读取 DuckDB。需要新增 `PgDataStore` 实现相同接口，通过 `DB_KIND` 切换。

上游设计：`openspec/specs/global/postgresql-timescaledb-migration.md` §4.2。

## Goals / Non-Goals

**Goals:**
- 实现 `PgDataStore` 类，接口与 `LocalDataStore` 对齐
- Scanner 通过 `DB_KIND` 注入 PgDataStore
- Scanner routes SQL 从 `$1` 参数迁移到模板字符串
- Orchestrator 健康检查适配 PG
- 保持 `DB_KIND=duckdb` 零退化

**Non-Goals:**
- 不实现数据迁移（Phase 3）
- 不修改 Dashboard 前端逻辑
- 不调整连续聚合（后续优化）

## Decisions

### D1: PgDataStore 与 LocalDataStore 共用接口契约

两者不强制实现同一 TypeScript 接口，但保持方法签名一致：
- `query(options)` → `MarketDataEvent[]`
- `batch(queries)` → `MarketDataEvent[][]`
- `getAvailableSymbols()` → `SymbolDescriptor[]`
- `getSyncStatus()` → `SyncStatus[]`

原因：LocalDataStore 是现有代码，修改其实现成本高。保持 duck typing 即可。

### D2: Scanner 入口工厂化

与 cli.ts 的 `createWriter()` 对称，Scanner 入口创建 `createDataStore()`：
```typescript
function createDataStore(): LocalDataStore | PgDataStore {
  return process.env.DB_KIND === 'postgresql'
    ? new PgDataStore(process.env.DATABASE_URL!)
    : new LocalDataStore(DB_PATH)
}
```

### D3: SQL 方言适配策略

Scanner routes 中的 SQL 语句需要从 DuckDB 方言（`$1`）改为 postgres.js 方言（模板字符串 `${param}`）。策略：
- 保持 SQL 语义不变（相同的 WHERE/JOIN/GROUP BY）
- 只改参数传递方式
- DuckDB 路径保留原 SQL（通过条件分支）

### D4: 查询结果类型适配

PG 返回的行类型与 DuckDB 略有不同（如 PG 的 `count(*)` 返回 `bigint` 字符串，DuckDB 返回 `number`）。PgDataStore 内部做类型转换，对外统一返回 `MarketDataEvent`。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| SQL 方言差异导致查询结果不一致 | Phase 2 完成后对比 DuckDB vs PG 扫描结果 |
| Scanner 查询性能下降 | 依赖 Phase 0 性能基准，小范围查询 PG 仅慢 1.2x |
| PgDataStore 连接池耗尽 | 配置 `max: 10`，Scanner 并发查询量可控 |
