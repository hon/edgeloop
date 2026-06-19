---
topic: "timescaledb-testing"
gotcha: "TimescaleDB Hypertable 写入绕过标准 PG 事务语义，传统 BEGIN/ROLLBACK 测试隔离无效，必须用独立测试数据库 + DROP DATABASE 策略"
related_skills: ["test-quality"]
domain: "data-pipeline"
lesson_number: 16
created: 2026-06-19
updated: 2026-06-19
---

# Lesson-016：TimescaleDB Hypertable 不支持事务回滚

## 上下文

PostgreSQL + TimescaleDB 迁移 Phase 0（2026-06-19）。在编写 7 表 PG DDL 和验证脚本时，设计测试隔离策略时发现 TimescaleDB Hypertable 的写入操作绕过标准 PG 事务语义。

## 问题

通常 PG 测试隔离采用 `BEGIN` → 执行测试 → `ROLLBACK` 模式，测试完成后数据库恢复原状，多个测试可共享同一数据库。但 TimescaleDB Hypertable 的 chunk 写入机制使此模式失效：

1. **写入 chunk 操作绕过事务** — INSERT 到 Hypertable 的数据提交到 chunk 后无法回滚
2. **DDL 无法回滚** — `CREATE TABLE` 和 `SELECT create_hypertable()` 在 PG 中不可回滚
3. **空间分区也受影响** — `add_dimension()` 等操作同样不可回滚

尝试用 `TRUNCATE` 清理 Hypertable 也会遇到问题——数据量大时慢，且不能保证完全清理干净。

## 根因

TimescaleDB Hypertable 的核心机制：数据按时间分区写入独立的 chunk（物理子表），chunk 的管理绕过标准 PG 事务语义以换取写入性能。这是 TimescaleDB 的设计特性，不是 bug。

## 解决方案

采用**独立测试数据库**策略。每个测试文件创建自己的数据库实例，测试结束后直接销毁：

```typescript
import postgres from 'postgres'

const TEST_DB = `trading_agents_test_${Date.now()}_${process.pid}`
const ADMIN_URL = 'postgres://ta:ta_dev@localhost:5432/trading_agents'
const TEST_DB_URL = `postgres://ta:ta_dev@localhost:5432/${TEST_DB}`

let sql: postgres.Sql

beforeAll(async () => {
  const admin = postgres(ADMIN_URL)
  await admin.unsafe(`CREATE DATABASE ${TEST_DB}`)
  await admin.end()

  sql = postgres(TEST_DB_URL)
  await sql.file('./migrations/001-init.sql')
}, 30000) // 超时放宽到 30s，首次建 Hypertable 可能较慢

afterAll(async () => {
  await sql.end()
  const admin = postgres(ADMIN_URL)
  await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`)
  await admin.end()
})
```

**关键设计点：**

1. 数据库名包含 `Date.now()` 和 `process.pid`，避免并发测试冲突
2. `beforeAll` 超时放宽到 30 秒——首次创建 Hypertable 需要较长时间
3. `DROP DATABASE WITH (FORCE)` 强制断开所有连接后删除
4. `admin` 连接串应指向一个已存在的通用数据库（如 `trading_agents`），用于执行管理操作

## 关联

- 上游设计：[PG 迁移测试策略 §7.1](../../openspec/specs/global/postgresql-timescaledb-migration.md#71-测试隔离)
- 相关模式：此问题与 DuckDB 并发冲突（lesson-012）类似——都是存储引擎的事务/并发特性限制了常规测试模式
- 项目影响：所有涉及 Hypertable 表的测试文件（pg-writer.test.ts、pg-store.test.ts 等）都必须采用此模式
