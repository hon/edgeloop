## Context

Phase 0 已交付：docker-compose.yml、migrations/001-init.sql、postgres devDep。Phase 1 在此基础上实现写入端代码，使 sync-engine CLI 能选择写入 DuckDB 或 PG。

上游设计参考：`openspec/specs/global/postgresql-timescaledb-migration.md` §4.1-4.3, §5。

## Goals / Non-Goals

**Goals:**
- 定义 `DbWriter` 接口，统一 DuckDB 和 PG 的写入契约
- 实现 `PgWriter`，使用 postgres.js 批量写入 7 张表
- 适配 `DuckDBWriter` 实现同一接口，零行为变更
- 改造 `SyncManager` 接受注入的 `DbWriter`
- `cli.ts` 通过 `DB_KIND` 环境变量选择 writer

**Non-Goals:**
- 不实现 PgDataStore（Phase 2）
- 不实现数据迁移脚本（Phase 3）
- 不修改 Docker（Phase 0 已完成）
- 不修改前端/Dashboard/Scanner

## Decisions

### D1: DbWriter 接口使用 async 方法签名

```typescript
export interface DbWriter {
  initialize(): Promise<void>
  insertCrypto(rows: CryptoKlineRow[]): Promise<void>
  insertAStock(rows: AKlineRow[]): Promise<void>
  // ... 其余 5 个 insert 方法
  close(): Promise<void>
}
```

原因：PG 批量写入是异步的，DuckDB 的逐行写入也是异步回调。统一 async 接口后 SyncManager 无需感知差异。

### D2: PgWriter 使用 ON CONFLICT DO NOTHING

替代 DuckDB 的逐行 try-catch 模式。7 张表的 UNIQUE 约束已在 Phase 0 的 001-init.sql 中定义。性能比逐行 try-catch 快 1~2 个数量级。

### D3: DuckDBWriter 通过 class DuckDBWriter implements DbWriter 方式适配

不修改 DuckDBWriter 的当前内部实现（writeLock、逐行 INSERT），仅包装已有方法使其签名匹配 DbWriter 接口。原因：最小化风险，DuckDB 写入路径已验证。

### D4: DB_KIND 环境变量统一读写路由

Phase 1 只影响写入端。`DB_KIND=postgresql` 时 sync-engine 使用 PgWriter，默认（duckdb）使用 DuckDBWriter。Phase 2 将同一变量扩展到读取端（PgDataStore）。原因：一个变量控制整个数据后端切换，降低复杂度。

### D5: postgres.js 连接管理

- PgWriter 使用 `max: 1`（sync-engine 单线程写入）
- 构造时不连接（延迟到 `initialize()` 中首次 `SELECT 1`）
- `close()` 调用 `sql.end()` 释放连接

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| DuckDBWriter 适配后行为变化 | Phase 1.5 验证：DB_KIND=duckdb 时全量同步对比 Phase 0 基线 |
| postgres.js 批量插入的 NULL 处理差异 | `sql(rows, ...columns)` 语法自动处理 undefined → NULL |
| SyncManager 构造函数变更破坏现有调用 | orchestrator/server/index.ts 也需更新，保持同步 |
| 批量写入失败后部分数据丢失 | ON CONFLICT DO NOTHING 是幂等的，重跑安全 |
