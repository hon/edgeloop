---
topic: "pg-migration-gotchas"
gotcha: "PG 迁移实施中常见的 3 个配置/环境陷阱：docker-compose 端口冲突、ESM 中 __dirname 不可用、TimescaleDB chunk_time_interval 整数溢出、postgres.js 模板字符串类型不兼容"
related_skills: ["error-handling-guide", "cto-orchestrate"]
domain: "data-pipeline"
lesson_number: 17
created: 2026-06-19
updated: 2026-06-19
---

# Lesson-017：PostgreSQL + TimescaleDB 迁移实施的常见陷阱

## 上下文

PostgreSQL + TimescaleDB 四阶段迁移（Phase 0-3，2026-06-19）。在实施过程中遇到了几个非显而易见的配置/环境陷阱，均不是 PG/TimescaleDB 自身的 bug，而是生态工具的交互细节。

## 陷阱 1：docker-compose 端口冲突（5432 → 5433）

### 问题

部分开发者本地已运行 PostgreSQL 实例占用默认 5432 端口。`docker-compose.yml` 中 `ports: "5432:5432"` 会导致容器启动失败：

```
Error: port 5432 is already allocated
```

### 根因

Docker Compose 端口映射绑定宿主机端口，无法检测或自动规避已占用端口。

### 解决方案

在 `docker-compose.yml` 中使用非默认端口映射，并通过环境变量引用：

```yaml
ports:
  - "${PG_PORT:-5433}:5432"
```

```bash
# 默认使用 5433
PG_PORT=5433 docker compose up -d postgres
DATABASE_URL=postgres://ta:ta_dev@localhost:5433/trading_agents pnpm dev
```

## 陷阱 2：ESM 模块中 `__dirname` 不可用

### 问题

Phase 1 的 `PgWriter` 需要读取 `migrations/001-init.sql`。在 CommonJS 中可以直接用 `path.join(__dirname, '../../migrations/001-init.sql')`。但在 ESM（`"type": "module"` 或 `.mts` 文件）中，`__dirname` 和 `__filename` 不可用，运行时报 `ReferenceError`。

### 根因

Node.js ESM 模块不提供 `__dirname`/`__filename` 全局变量，这些是 CommonJS 的 wrapper 注入。

### 解决方案

使用 `import.meta.url` + `fileURLToPath`：

```typescript
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const migrationsPath = join(__dirname, '../../migrations/001-init.sql')
const sql = await readFile(migrationsPath, 'utf-8')
```

或使用 `import.meta.dirname`（Node.js 21.2+，实验中）。

## 陷阱 3：`chunk_time_interval` 整数溢出

### 问题

`kline_crypto` 表的分区键是 `BIGINT`（Unix 毫秒），`chunk_time_interval` 传入的 `86400000 * 30`（30 天毫秒值 = 2,592,000,000）在 TypeScript 中计算正常，但某些 PG 版本或客户端可能触发整数溢出。

### 根因

TimescaleDB 的 `chunk_time_interval` 在 `BIGINT` 分区键场景下接受 `BIGINT` 值，但如果通过 JavaScript 的 `Number` 传递，可能因精度丢失或类型转换导致边界异常。

### 解决方案

在 `001-init.sql` 中显式使用 `::bigint` 类型转换：

```sql
SELECT create_hypertable('kline_crypto', 'timestamp_start',
    chunk_time_interval => (86400000 * 30)::bigint);  -- 30 天，显式 ::bigint
```

避免在 JS/TS 层计算后传入 SQL，直接在 DDL 中完成计算。

## 陷阱 4：`postgres.js` 模板字符串类型兼容性

### 问题

`postgres.js` 的 `sql` 模板标签在 TypeScript strict 模式下，`sql` 的输入 `rows` 参数类型推断可能与预期的行类型不完全匹配。例如：

```typescript
// CryptoKlineRow 的某些可选字段类型与 postgres.js 期望不完全一致
await sql`INSERT INTO kline_crypto ${sql(rows, ...CRYPTO_COLUMNS)}`
```

`sql(rows, ...CRYPTO_COLUMNS)` 的第二个参数是 `readonly string[]`，但 TypeScript 推断 `CRYPTO_COLUMNS` 为 `string[]`，有时会触发类型不兼容警告。

### 解决方案

使用 `as const` 声明列名数组：

```typescript
const CRYPTO_COLUMNS = [
  'exchange', 'symbol', 'interval', 'timestamp_start',
  // ...
] as const
```

同时在 `insertCrypto` 方法签名中确保 `rows` 类型为 `readonly CryptoKlineRow[]`。

## 影响领域

- [数据管道](../INDEX.md#领域数据管道-data-pipeline)

## 关联文件

- `docker-compose.yml`
- `src/data-storage/sync-engine/src/sink/pg-writer.ts`
- `src/data-storage/sync-engine/migrations/001-init.sql`
