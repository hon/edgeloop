# PostgreSQL + TimescaleDB 迁移设计

> 最后更新: 2026-06-19 | 状态: ✅ 迁移完成 (2026-06-19)

---

## 1. 背景

### 1.1 当前架构

项目使用 DuckDB 作为本地分析型数据库（ADR-001，2026-06-06）。数据管道为：

```
sync-engine → DuckDB (kline.db) → LocalDataStore → Scanner / 回测等消费者
```

7 张表全部在单个 `.duckdb` 文件中：`kline_crypto`、`kline_a`、`adjust_factor_a`、`stock_info`、`pytdx_financial`、`pytdx_xdxr`、`pytdx_category`。

### 1.2 迁移动因

| 动因 | 描述 | 紧迫度 |
|------|------|--------|
| **A — 多进程并发冲突** | sync-engine（CLI）、scanner（Fastify 服务）、orchestrator（Fastify 服务）三个进程共享同一 `.duckdb` 文件。已知事故（Lesson-012，pause/resume 竞态），且 DuckDB 单写入者模型无法从根本上解决。 | 🔴 已出现 |
| **B — 实时行情写入** | ws-subscription（Rust 独立进程）即将建设，需要高并发流式写入能力。DuckDB 不适合高频逐条写入。 | 🟡 即将需要 |
| **D — 长期架构演进** | 项目将新增回测引擎、交易记录、交易打分等服务，均需数据库访问。C/S 架构比嵌入式文件共享更适合多服务场景。 | 🟢 长期 |
| **E — 功能覆盖** | DuckDB 作为嵌入式分析引擎，在并发、流式写入、自动分区、连续聚合等方面存在固有限制。 | 🟢 确定性 |

### 1.3 决策

选择 **PostgreSQL 17 + TimescaleDB 扩展** 作为统一数据存储：

- 解决多进程并发问题（PG 完整 MVCC）
- TimescaleDB Hypertable 自动按时间分区，天然适配所有时序表
- Continuous Aggregate 支持自动多粒度 K 线聚合
- JSONB 类型可覆盖交易记录、交易打分等未来应用层需求，单库替代 NoSQL
- 本地开发用 Docker Compose 管理，部署方案后期确定

---

## 2. 目标架构

### 2.1 新数据流

```
sync-engine ──────────────────────────────────────────────────┐
  (OkxAdapter / TickFlowAdapter / PytdxAdapter)               │
       │                                                      │
       ▼                                                      ▼
┌─────────────────────┐    ┌──────────────────────────┐
│  PgWriter            │    │  DuckDBWriter (保留过渡)   │
│  (COPY 批量写入)      │    │  (逐行 INSERT, fallback)   │
└──────────┬──────────┘    └──────────┬───────────────┘
           │                          │
           ▼                          ▼
┌──────────────────────┐   ┌──────────────────┐
│  PostgreSQL +         │   │  DuckDB           │
│  TimescaleDB          │   │  (Phase 3 移除)    │
│  (edgeloop)     │   └──────────────────┘
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  PgDataStore          │       ← 新增
│  (pg.Pool 连接池)      │
│                       │
│  query()              │
│  batch()              │
│  getAvailableSymbols()│
│  getSyncStatus()      │
└──────┬────────┬──────┘
       │        │
       ▼        ▼
  Scanner    回测引擎(未来)
              交易记录(未来)
              交易打分(未来)
```

### 2.2 服务访问矩阵

| 服务 | 访问模式 | 连接方式 |
|------|---------|---------|
| sync-engine (CLI) | 写入（批量） | 临时连接，任务完成后断开 |
| scanner (Fastify) | 读取（查询） | 长连接池 |
| orchestrator (Fastify) | 读取（健康检查） | 长连接池 |
| 回测引擎（未来） | 读取（大量扫描） | 连接池 |
| 交易记录服务（未来） | 读写 | 连接池 |
| 交易打分服务（未来） | 读写 | 连接池 |
| Admin 管理页面 | 读取（状态展示） | 通过 orchestrator API |

### 2.3 数据库驱动选择

选用 **`postgres.js`** 替代 Node.js 生态中最常见的 `pg`：

| 维度 | `pg` | `postgres.js` |
|------|------|--------------|
| API 风格 | 回调 + Promise 混用 | 原生 async/await |
| 连接池 | 内置 Pool | 自动连接管理 |
| TypeScript | `@types/pg` 第三方维护 | 内置类型 |
| 包体积 | 较大 | 极小（~8KB） |
| 社区 | 极成熟 | 快速增长，Deno 首选 |
| Prepared Statement | 手动管理 | 自动参数化，防 SQL 注入 |

两种均可。选 `postgres.js` 因为代码更简洁（与项目中现有的 async/await 风格一致），且内置 TypeScript 类型、自动参数化防注入、连接池自动管理。**此决策已最终确认，Phase 1 实施时直接使用 `postgres.js`。**

---

## 3. 数据库设计

### 3.1 表结构

所有建表 SQL 保持在 `src/data-storage/sync-engine/migrations/` 目录下，替代当前 `schema.ts` 中的 `SCHEMA_SQL` 常量。

#### 3.1.1 kline_crypto（Hypertable）

```sql
CREATE TABLE IF NOT EXISTS kline_crypto (
    exchange         VARCHAR NOT NULL,
    symbol           VARCHAR NOT NULL,
    "interval"       VARCHAR NOT NULL,
    timestamp_start  BIGINT  NOT NULL,
    open             DOUBLE PRECISION NOT NULL,
    high             DOUBLE PRECISION NOT NULL,
    low              DOUBLE PRECISION NOT NULL,
    close            DOUBLE PRECISION NOT NULL,
    volume           DOUBLE PRECISION NOT NULL,
    quote_volume     DOUBLE PRECISION DEFAULT 0,
    trades_count     BIGINT  DEFAULT 0,
    taker_buy_volume DOUBLE PRECISION DEFAULT 0,
    taker_buy_quote  DOUBLE PRECISION DEFAULT 0,
    open_interest    DOUBLE PRECISION DEFAULT 0,
    is_complete      BOOLEAN DEFAULT TRUE,
    fetched_at       TIMESTAMPTZ DEFAULT now(),
    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

SELECT create_hypertable('kline_crypto', 'timestamp_start',
    chunk_time_interval => 86400000 * 30);  -- 按月分区
```

**与现有 DuckDB schema 的差异：**
- `DOUBLE` → `DOUBLE PRECISION`（PG 方言）
- `TIMESTAMP` → `TIMESTAMPTZ`（PG 推荐带时区）
- `timestamp_start` 保留为 `BIGINT`（Unix 毫秒），而非转换为 `TIMESTAMPTZ`——保持与现有代码（如 `CryptoKlineRow.timestampStart: number`）的兼容
- `kline_crypto` 不设 `data_source` 列，以 `exchange` 标识来源——与 A 股表（需 `data_source` 区分 TICKFLOW/PYTDX）不同，加密货币的交易所标识本身就唯一确定数据来源
- 无语义变更，字段名和约束完全一致

#### 3.1.2 kline_a（Hypertable）

```sql
CREATE TABLE IF NOT EXISTS kline_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    "interval"      VARCHAR         NOT NULL,
    date_closed     DATE            NOT NULL,
    open            DECIMAL(20,4)   NOT NULL,
    high            DECIMAL(20,4)   NOT NULL,
    low             DECIMAL(20,4)   NOT NULL,
    close           DECIMAL(20,4)   NOT NULL,
    volume          BIGINT          NOT NULL,
    amount          DECIMAL(28,4)   DEFAULT 0,
    adjust_flag     VARCHAR         NOT NULL DEFAULT 'none',
    change_ratio    DECIMAL(12,4),
    turnover_rate   DECIMAL(12,4),
    trade_days      BIGINT,
    fetched_at      TIMESTAMPTZ     DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)
);

SELECT create_hypertable('kline_a', 'date_closed',
    chunk_time_interval => INTERVAL '1 month');
```

#### 3.1.3 adjust_factor_a（Hypertable）

```sql
CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    date            DATE            NOT NULL,
    adj_factor      DECIMAL(20,8)   NOT NULL,
    UNIQUE (instrument_id, date, data_source)
);

SELECT create_hypertable('adjust_factor_a', 'date',
    chunk_time_interval => INTERVAL '1 year');
```

#### 3.1.4 stock_info（普通表，非时序）

```sql
CREATE TABLE IF NOT EXISTS stock_info (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    stock_name      VARCHAR,
    list_date       DATE,
    delist_date     DATE,
    market          VARCHAR,
    industry        VARCHAR,
    status          VARCHAR,
    PRIMARY KEY (instrument_id, data_source)
);
```

#### 3.1.5 pytdx_financial（Hypertable）

```sql
CREATE TABLE IF NOT EXISTS pytdx_financial (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    report_date     DATE            NOT NULL,
    eps             DECIMAL(10,4),
    roe             DECIMAL(10,4),
    profit_yoy      DECIMAL(10,4),
    gross_margin    DECIMAL(10,4),
    debt_ratio      DECIMAL(10,4),
    UNIQUE (instrument_id, report_date)
);

SELECT create_hypertable('pytdx_financial', 'report_date',
    chunk_time_interval => INTERVAL '1 year');
```

#### 3.1.6 pytdx_xdxr（Hypertable）

```sql
CREATE TABLE IF NOT EXISTS pytdx_xdxr (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    ex_date         DATE            NOT NULL,
    category        VARCHAR,
    fenghong_before DECIMAL(10,4),
    fenghong_after  DECIMAL(10,4),
    UNIQUE (instrument_id, ex_date, category)
);

SELECT create_hypertable('pytdx_xdxr', 'ex_date',
    chunk_time_interval => INTERVAL '1 year');
```

#### 3.1.7 pytdx_category（普通表，非时序）

```sql
CREATE TABLE IF NOT EXISTS pytdx_category (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    category_name   VARCHAR         NOT NULL,
    category_type   VARCHAR         NOT NULL DEFAULT 'industry',
    UNIQUE (instrument_id, category_name, category_type)
);
```

### 3.2 Hypertable 分区策略汇总

| 表 | 分区键 | 分区间隔 | 说明 |
|---|--------|---------|------|
| `kline_crypto` | `timestamp_start` (BIGINT) | 30 天 | 加密货币高频，月分区平衡查询和分区数量 |
| `kline_a` | `date_closed` (DATE) | 1 月 | A 股日线数据，按月自然分区 |
| `adjust_factor_a` | `date` (DATE) | 1 年 | 复权因子低频更新，年分区足够 |
| `pytdx_financial` | `report_date` (DATE) | 1 年 | 财务数据季/年频，年分区 |
| `pytdx_xdxr` | `ex_date` (DATE) | 1 年 | 除权除息低频，年分区 |

> **关于 `chunk_time_interval` 单位差异：** `kline_crypto` 使用数值（`86400000 * 30`，即 30 天的毫秒值），其他表使用 `INTERVAL` 语法。这是因为 `kline_crypto` 的分区键 `timestamp_start` 是 `BIGINT`（Unix 毫秒），而其他表的分区键是 `DATE` 类型。TimescaleDB 根据分区键类型决定 `chunk_time_interval` 的单位。

### 3.3 索引策略

`UNIQUE` 约束在 PG 中自动创建 B-tree 索引，覆盖了大部分查询场景。但以下高频查询模式需要额外关注：

| 查询模式 | 使用方 | 索引状态 | 说明 |
|---------|--------|---------|------|
| `WHERE exchange, symbol, "interval"` | scanner 按交易对查询 | ✅ UNIQUE 索引前 3 列已覆盖 | kline_crypto 的 UNIQUE 索引自动加速此查询 |
| `SELECT DISTINCT exchange, symbol` | `getAvailableSymbols()` | ✅ UNIQUE 索引前缀命中 | 索引跳跃扫描（Index Skip Scan） |
| `WHERE instrument_id, data_source` | scanner 按标的查询 A 股 | ✅ UNIQUE 索引前缀已覆盖 | kline_a, adjust_factor_a 等 |
| `WHERE exchange AND timestamp_start BETWEEN` | scanner 时间范围扫描 | ⚠️ 需关注 | Hypertable 按 `timestamp_start` 分区，chunk 剪枝已提供主要加速；如需进一步优化，可创建 `(exchange, timestamp_start)` 复合索引 |
| `WHERE data_source, instrument_id` | admin 管理页面聚合查询 | ⚠️ 需关注 | 当前 UNIQUE 索引的列顺序是 `(instrument_id, data_source, ...)`，若查询以 `data_source` 为先导列，可能无法命中索引。如 admin 页面出现慢查询，可追加 `(data_source, instrument_id)` 索引 |

**原则：** Phase 1/2 不提前创建额外索引——先用默认的 UNIQUE 索引 + Hypertable 分区剪枝，Phase 2 扫描验证时根据 `EXPLAIN ANALYZE` 结果决定是否需要追加索引。TimescaleDB 的空间分区也可作为后续优化手段（对 `exchange` / `instrument_id` 列启用空间维度分区）。

### 3.4 数值类型精度说明

**关键差异：** DuckDB 的数值列使用 `DOUBLE`（IEEE 754 64-bit 浮点），而 PG 中 A 股相关表使用了 `DECIMAL`（定点数）。这可能导致迁移前后的数值精度差异：

| 表 | DuckDB 列 | PG 列 | 精度影响 |
|---|----------|-------|---------|
| `kline_crypto` | `DOUBLE`（OHLCV） | `DOUBLE PRECISION` | ✅ 无影响，完全一致 |
| `kline_a` | OHLC 列（DuckDB 中待确认类型） | `DECIMAL(20,4)` | ⚠️ 若 DuckDB 中为 DOUBLE，迁移时浮点误差可能在第 4 位小数后。Phase 0.6 需先确认 DuckDB 实际类型。若 DuckDB 中已是定点数（上层已做精度控制），则无影响 |
| `kline_a` | `amount` | `DECIMAL(28,4)` | 成交额数值较大（亿级别），28 位精度足够 |
| `adjust_factor_a` | `adj_factor` | `DECIMAL(20,8)` | 复权因子需要高精度（8 位小数），确保前复权/后复权计算的累积误差可控 |

**迁移脚本处理：** Phase 3 的 `migrate-duckdb-to-pg.ts` 中，对 `DECIMAL` 列使用 `ROUND(value, N)` 显式截断，而非依赖 PG 的隐式类型转换。

### 3.5 Continuous Aggregate（后续可选优化）

Phase 2 完成后，如果有多粒度 K 线需求（从 1m 原始数据自动聚合出 5m/15m/1h/1D），可用 Continuous Aggregate 替代当前的手动同步：

```sql
CREATE MATERIALIZED VIEW kline_crypto_1h
WITH (timescaledb.continuous) AS
SELECT exchange, symbol,
       time_bucket('1 hour', to_timestamp(timestamp_start / 1000)) AS bucket,
       FIRST(open, timestamp_start) AS open,
       MAX(high) AS high,
       MIN(low) AS low,
       LAST(close, timestamp_start) AS close,
       SUM(volume) AS volume
FROM kline_crypto
GROUP BY exchange, symbol, bucket;
```

这不是 Phase 1/2 的范围，但架构应为此预留空间。

---

## 4. 组件设计

### 4.1 PgWriter（替换 DuckDBWriter）

**文件：** `src/data-storage/sync-engine/src/sink/pg-writer.ts`

```typescript
import postgres from 'postgres'

/** kline_crypto 插入时需要的列名（与 schema 字段顺序一致） */
const CRYPTO_COLUMNS = [
  'exchange', 'symbol', 'interval', 'timestamp_start',
  'open', 'high', 'low', 'close', 'volume',
  'quote_volume', 'trades_count', 'taker_buy_volume', 'taker_buy_quote',
  'open_interest', 'is_complete',
] as const

export class PgWriter implements DbWriter {
  private sql: postgres.Sql

  constructor(connectionString: string) {
    this.sql = postgres(connectionString, {
      max: 1,  // sync-engine 是单线程写入，单连接即可
    })
  }

  async initialize(): Promise<void> {
    // 执行迁移文件
    // 与 DuckDBWriter.initialize() 行为一致
  }

  async insertCrypto(rows: CryptoKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    // postgres.js 批量插入：this.sql(rows, column1, column2, ...)
    await this.sql`
      INSERT INTO kline_crypto ${this.sql(rows, ...CRYPTO_COLUMNS)}
      ON CONFLICT (exchange, symbol, "interval", timestamp_start) DO NOTHING
    `
  }

  // ... insertAStock, insertAdjustFactor, 等同理

  async close(): Promise<void> {
    await this.sql.end()
  }
}
```

**关键设计点：**
- 使用 `postgres.js` 的模板字符串语法，天然防 SQL 注入
- 批量插入使用 `this.sql(rows, col1, col2, ...)` 语法——传入行数组和列名字符串，由驱动自动展开为多行 VALUES
- `INSERT ... ON CONFLICT DO NOTHING` 替代 DuckDB 的逐行 try-catch
- 批量写入性能比 DuckDB 当前逐行 INSERT 快 1~2 个数量级
- `PgWriter` 不暴露通用 `query()` 方法——写入端的查询需求通过专门的 status 方法（如 `getRowCount()`）提供，保持接口最小化

### 4.2 PgDataStore（替换 LocalDataStore）

**文件：** `src/market-interface/data/src/pg-store.ts`

```typescript
import postgres from 'postgres'

export class PgDataStore {
  private sql: postgres.Sql

  constructor(connectionString: string) {
    this.sql = postgres(connectionString, {
      max: 10,  // 连接池，scanner 可并发查询
    })
  }

  async query(options: QueryOptions): Promise<MarketDataEvent[]> {
    const { exchange, pureSymbol } = this.parseSymbol(options.symbol)

    if (PgDataStore.A_STOCK_EXCHANGES.has(exchange)) {
      return this.queryAKline(exchange, pureSymbol, ...)
    }
    return this.queryCrypto(exchange || 'OKX', pureSymbol, ...)
  }

  // queryCrypto, queryAKline, getAvailableSymbols, getSyncStatus
  // SQL 语句与 LocalDataStore 一致，参数风格从 $1 → postgres.js 模板字符串
}
```

**与 LocalDataStore 的接口对齐：**
- `query(options)` → `MarketDataEvent[]` ✅ 不变
- `batch(queries)` → `MarketDataEvent[][]` ✅ 不变
- `getAvailableSymbols(filter)` → `SymbolDescriptor[]` ✅ 不变
- `getSyncStatus()` → `SyncStatus[]` ✅ 不变

消费者代码只需改构造函数注入，调用方式不变。

### 4.3 DbWriter 接口（抽象层）

**文件：** `src/data-storage/sync-engine/src/sink/types.ts`（新增）

```typescript
export interface DbWriter {
  initialize(): Promise<void>
  insertCrypto(rows: CryptoKlineRow[]): Promise<void>
  insertAStock(rows: AKlineRow[]): Promise<void>
  insertAdjustFactor(rows: AdjustFactorRow[]): Promise<void>
  insertStockInfo(rows: StockInfoRow[]): Promise<void>
  insertPytdxFinancial(rows: PytdxFinancialRow[]): Promise<void>
  insertPytdxXdxr(rows: PytdxXdxrRow[]): Promise<void>
  insertPytdxCategory(rows: PytdxCategoryRow[]): Promise<void>
  close(): Promise<void>
}

export type DbWriterKind = 'duckdb' | 'postgresql'
```

`SyncManager` 构造函数接受 `DbWriter` 而非具体类，通过环境变量选择实现：

```typescript
const writer: DbWriter = process.env.DB_KIND === 'pg'
  ? new PgWriter(process.env.DATABASE_URL!)
  : new DuckDBWriter(dbPath)
```

---

## 5. 配置与环境

### 5.1 docker-compose.yml

```yaml
version: '3.9'
services:
  postgres:
    image: timescale/timescaledb:latest-pg17
    container_name: edgeloop-postgres
    environment:
      POSTGRES_DB: edgeloop
      POSTGRES_USER: ta
      POSTGRES_PASSWORD: ta_dev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ta -d edgeloop"]
      interval: 5s
      timeout: 3s
      retries: 5

volumes:
  pgdata:
```

### 5.2 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DATABASE_URL` | 无默认值（必填，由 `.env` / 环境变量提供） | PG 连接串。源码内禁止明文回退，见 `openspec/specs/global--database-url-config/spec.md` |
| `DB_KIND` | `duckdb`（Phase 1）/ `postgresql`（Phase 2+） | **已移除**（Phase 3 彻底删除 DuckDB，现仅 PG 单后端，代码中不再读取该变量）。本节其余 DB_KIND 描述均为 Phase 1~2 历史设计 |

> 注：`sync-engine` 现固定写入 PG（`DATABASE_URL` 必填），无 `DB_KIND` 开关；`DbWriterKind` 仅作接口演进的历史记录。

### 5.3 连接故障处理

**关键差异：** DuckDB 是本地文件，不存在网络故障；PostgreSQL 是 C/S 架构，必须处理连接失败、断连重试、连接池耗尽等场景。

#### 5.3.1 启动时连接就绪检查

所有 PG 客户端在初始化时必须验证连接可用性，而非假定 PG 已就绪：

```typescript
// PgWriter / PgDataStore 构造后的就绪检查
async function ensureConnection(sql: postgres.Sql, retries = 5, delayMs = 2000): Promise<void> {
  for (let i = 0; i < retries; i++) {
    try {
      await sql`SELECT 1`
      return
    } catch (err) {
      if (i === retries - 1) {
        throw new Error(`PG 连接失败（已重试 ${retries} 次）: ${String(err)}`)
      }
      console.warn(`[pg] 连接重试 ${i + 1}/${retries}...`)
      await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }
}
```

- SyncManager 在 `SyncManager.run()` 入口处调用 `ensureConnection()`，失败时直接退出并给出明确错误信息
- Scanner 在 Fastify 启动 hook 中调用，PG 不可用时服务不启动（而非启动后查询崩溃）

#### 5.3.2 长连接断线重连

Scanner 和 orchestrator 使用长连接池，需要处理闲置超时和网络闪断：

```typescript
// postgres.js 的连接超时配置
const sql = postgres(DATABASE_URL, {
  max: 10,
  idle_timeout: 30,           // 闲置 30s 后释放连接
  connect_timeout: 10,        // 初始连接超时 10s
  max_lifetime: 60 * 30,      // 连接最大存活 30 分钟，定期轮换
})
```

- `postgres.js` 内置自动重连——连接池中的连接被释放后，下次查询会自动创建新连接
- Scanner 查询异常时捕获 `postgres.js` 的连接错误，返回 503 而非崩溃

#### 5.3.3 服务启动依赖顺序

```
docker compose up -d postgres  →  等待 healthcheck  →  pnpm db:migrate  →  pnpm dev
```

- `pnpm db:up` script 中用 `pg_isready` 轮询替代 `sleep 2` hack（见下文 §5.4 script 更新）
- Scanner / orchestrator 的 `dev` 启动脚本中先执行 `ensureConnection()`，PG 未就绪时循环等待（带超时）

#### 5.3.4 写操作幂等性

- `INSERT ... ON CONFLICT DO NOTHING` 天然幂等（重复写入同一批数据不产生副作用）
- 若写入中途 PG 断连，sync-engine 重启后可安全重跑同一批次（依赖 checkpoint 机制）

---

### 5.4 修订后的 pnpm scripts

```json
{
  "scripts": {
    "db:up": "docker compose up -d postgres && pnpm db:wait && pnpm db:migrate",
    "db:down": "docker compose down",
    "db:reset": "docker compose down -v && docker compose up -d postgres && pnpm db:wait",
    "db:wait": "until docker compose exec -T postgres pg_isready -U ta -d edgeloop; do echo '等待 PG 就绪...'; sleep 1; done",
    "db:migrate": "tsx src/data-storage/sync-engine/src/migrate.ts",
    "db:migrate:from-duckdb": "tsx scripts/migrate-duckdb-to-pg.ts"
  }
}
```

> **说明：** `db:wait` 使用 `pg_isready` 轮询替代 `sleep 2` hack，确保迁移在 PG 真正就绪后才执行。`pg_isready` 是 PostgreSQL 官方提供的就绪检查工具，比 TCP 端口检测更可靠。

---

## 6. 迁移计划（四阶段）

### 6.0 Phase 0：Schema 兼容性预验证  ✅ 完成 (2026-06-19)

**目标：** 在编码前验证 PG schema 的行为与 DuckDB 一致，避免 Phase 1 中返工。

**任务清单：**

| # | 任务 | 说明 | 估算 |
|---|------|------|------|
| 0.1 | 建 PG 测试环境 | `docker compose up -d postgres`，执行 `001-init.sql` | 0.5h |
| 0.2 | BIGINT 列范围查询性能对比 | 构造 100 万行数据，对比 `WHERE timestamp_start BETWEEN ? AND ?` 在 DuckDB vs PG（TimescaleDB chunk 剪枝）的耗时 | 1h |
| 0.3 | DECIMAL vs DOUBLE 聚合精度差异 | `SUM(volume)`, `AVG(close)` 在两种类型下的结果精度对比 | 1h |
| 0.4 | PG 大小写敏感性验证 | PG 默认折叠未引用标识符为小写，验证 `"interval"`、`data_source` 等列的引用方式是否正确 | 0.5h |
| 0.5 | TIMESTAMPTZ vs Unix 毫秒转换开销 | `to_timestamp(timestamp_start / 1000)` 的性能基准测试（为后续 Continuous Aggregate 和查询优化提供数据） | 1h |
| 0.6 | 确认 `kline_a` OHLC 在 DuckDB 中的实际存储类型 | 读取 DuckDB schema，确认 `open/high/low/close` 是 `DOUBLE` 还是定点数，决定 PG 中 `DECIMAL(20,4)` 是否需要迁移精度处理 | 0.5h |

**Phase 0 通过标准：**
- 所有查询结果在 DuckDB 和 PG 之间的数值误差 ≤ 0.01%
- 查询性能差异 ≤ 2x（PG 允许慢于单机 DuckDB，但不可出现数量级差异）
- Schema 迁移 SQL 无语法错误，在 `pg_isready` 后能成功执行

**预估：4.5h（0.5 工作日）**

---

### 6.1 Phase 1：基础设施 + PgWriter  ✅ 完成 (2026-06-19)

**目标：** 写入端可用，双写验证。

**任务清单：**

| # | 任务 | 文件/模块 | 估算 |
|---|------|----------|------|
| 1.1 | 创建 docker-compose.yml | 项目根目录 | 0.5h |
| 1.2 | 创建迁移 SQL 文件 | `src/data-storage/sync-engine/migrations/001-init.sql` | 1h |
| 1.3 | 定义 `DbWriter` 接口 | `sync-engine/src/sink/types.ts` | 0.5h |
| 1.4 | 实现 `PgWriter` | `sync-engine/src/sink/pg-writer.ts` | 4h |
| 1.5 | `DuckDBWriter` 实现 `DbWriter` 接口（适配） | `sync-engine/src/sink/db-writer.ts` | 1h |
| 1.6 | `SyncManager` 构造函数改为接受 `DbWriter` | `sync-engine/src/sync-manager.ts` | 1h |
| 1.7 | `cli.ts` 根据 `DB_KIND` 环境变量选择写入端 | `sync-engine/src/cli.ts` | 1h |
| 1.8 | 新增 `postgres` | `sync-engine/package.json` | 0.5h |
| 1.9 | 验证：全量同步 OKX 数据到 PG，对比 DuckDB | 手动验证 | 2h |
| 1.10 | 更新测试 | `db-writer.test.ts` 等 | 3h |

**Phase 1 验证标准：**
- `docker compose up -d` 启动 PG
- `pnpm db:migrate` 建表成功
- `DB_KIND=postgresql pnpm sync` 全量同步数据写入 PG
- 可在 PG 中查到完整数据（`SELECT count(*) FROM kline_crypto`）
- 切换 `DB_KIND=duckdb` 仍能正常工作

### 6.2 Phase 2：PgDataStore  ✅ 完成 (2026-06-19)

**目标：** 读取端切换到 PG。

| # | 任务 | 文件/模块 | 估算 |
|---|------|----------|------|
| 2.1 | 实现 `PgDataStore` | `market-interface/data/src/pg-store.ts` | 4h |
| 2.2 | `market-interface/data/src/index.ts` 导出 `PgDataStore` | — | 0.5h |
| 2.3 | scanner 注入 `PgDataStore` | `strategy-signal/scanner/server/index.ts` | 1h |
| 2.4 | scanner routes 适配（SQL 方言从 `$1` 参数切换为模板字符串） | `scanner-routes.ts`、`scanner-all-routes.ts` | 2h |
| 2.5 | scanner service 适配（查询结果类型适配） | `scanner-service.ts` | 2h |
| 2.6 | orchestrator 健康检查改 PG | `admin.ts` | 1h |
| 2.7 | 前端类型更新 | `admin/web/src/types.ts`、`handlers.ts` | 1h |
| 2.8 | 更新测试（DuckDB mock → PG test db） | `local-store.test.ts`、`admin.test.ts` | 5h |

**Phase 2 验证标准：**
- Scanner 通过 PG 端读取运行扫描，结果与 DuckDB 端一致
- Admin 页面显示 PG 连接正常
- 通过环境变量 `DB_KIND=postgresql|duckdb` 可切换读取端（与写入端共用同一变量，统一控制）

### 6.3 Phase 3：数据迁移 + 旧代码清理  ✅ 完成 (2026-06-19)

**目标：** 彻底移除 DuckDB。

| # | 任务 | 文件/模块 | 估算 |
|---|------|----------|------|
| 3.1 | DuckDB → PG 历史数据迁移脚本 | `scripts/migrate-duckdb-to-pg.ts` | 2h |
| 3.2 | 执行迁移并校验完整性（含数值精度校验） | 手动操作 | 2h |
| 3.3 | 从项目移除 `duckdb` 依赖 | 两个包的 package.json | 0.5h |
| 3.4 | 移除 `DuckDBWriter` | 删除 `db-writer.ts` | 0.5h |
| 3.5 | 移除 `LocalDataStore` | 删除 `local-store.ts` | 0.5h |
| 3.6 | 清理 tsup config | `market-interface/data/tsup.config.ts` | 0.5h |
| 3.7 | 全量测试通过 | `pnpm test` | 1h |
| 3.8 | 更新架构文档 | `architecture-overview.md`、ADR-001 → ADR-004 | 1h |

**Phase 3 验证标准：**
- `pnpm build` 无 DuckDB 引用
- `pnpm test` 全量通过
- 移除 Docker volume 后重新全量同步，数据完整
- `kline.db` 文件可安全删除

### 6.4 总时间线 ✅ 全部完成

```
Phase 0 ✅           Phase 1 ✅            Phase 2 ✅            Phase 3 ✅
┌───────────────┐   ┌──────────────────┐   ┌──────────────────┐   ┌────────────────┐
│ Schema 预验证  │   │ PgWriter          │   │ PgDataStore       │   │ 迁移数据        │
│ + 性能基准    │   │ + Docker          │   │ + scanner 切换     │   │ 移除 DuckDB    │
│               │   │ + 双写验证        │   │ + 读取验证        │   │ 清理代码        │
│               │   │                   │   │                   │   │                │
│ ←── 验证 OK ──→  │ ←── 写入 OK ──→   │   │ ←── 读写 OK ──→  │   │ ←── 清理完成 ──→│
└───────────────┘   └──────────────────┘   └──────────────────┘   └────────────────┘

总变更: 25 files, +364/-2,409 行
写入性能: PgWriter 30,084 rows/s vs DuckDB 2,376 rows/s (12.7x faster)
测试: 189 tests pass (含独立 PG 数据库集成测试)
```

---

## 7. 测试策略

### 7.1 测试隔离

**⚠️ 关键约束：TimescaleDB Hypertable 不支持事务回滚。** 写入 chunk 的操作绕过标准 PG 事务语义，`CREATE TABLE` / `create_hypertable()` 等 DDL 也无法回滚。因此传统的事务回滚隔离方案（`BEGIN` + `ROLLBACK`）对 Hypertable 无效。

采用**独立测试数据库**策略——每个测试文件操作自己的数据库实例，测试结束后销毁：

```typescript
// 测试文件使用独立数据库，测试结束后 DROP DATABASE
import postgres from 'postgres'

const TEST_DB = `edgeloop_test_${Date.now()}_${process.pid}`
const ADMIN_URL = 'postgres://ta:ta_dev@localhost:5432/edgeloop'
const TEST_DB_URL = `postgres://ta:ta_dev@localhost:5432/${TEST_DB}`

let sql: postgres.Sql

beforeAll(async () => {
  // 用 admin 连接创建测试数据库
  const admin = postgres(ADMIN_URL)
  await admin.unsafe(`CREATE DATABASE ${TEST_DB}`)
  await admin.end()

  // 连接测试库并执行迁移
  sql = postgres(TEST_DB_URL)
  await sql.file('./migrations/001-init.sql')
}, 30000) // 超时放宽到 30s，首次建库/建 Hypertable 可能较慢

afterAll(async () => {
  await sql.end()
  // 销毁测试数据库
  const admin = postgres(ADMIN_URL)
  await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`)
  await admin.end()
})

// 每个测试用例通过 TRUNCATE 恢复干净状态（对非时序表有效）
// Hypertable 采用 DELETE + 重建 Hypertable（如果需要完全隔离）
beforeEach(async () => {
  // 非时序表：TRUNCATE 快速清空
  await sql.unsafe('TRUNCATE stock_info, pytdx_category RESTART IDENTITY CASCADE')
  // 时序表（Hypertable）：DELETE 清空数据，保留 Hypertable 结构
  await sql.unsafe('DELETE FROM kline_crypto')
  await sql.unsafe('DELETE FROM kline_a')
  await sql.unsafe('DELETE FROM adjust_factor_a')
  await sql.unsafe('DELETE FROM pytdx_financial')
  await sql.unsafe('DELETE FROM pytdx_xdxr')
})
```

**测试文件粒度建议：**
- `pg-writer.test.ts`：独立数据库，聚焦写入逻辑和 `ON CONFLICT DO NOTHING` 语义
- `pg-store.test.ts`：独立数据库，聚焦查询路由、SQL 方言适配
- `sync-manager.test.ts`：使用 `DbWriter` mock，不访问真实 PG（与当前 DuckDB mock 策略一致）

### 7.2 测试文件变更

| 测试文件 | 操作 | 说明 |
|---------|------|------|
| `test/db-writer.test.ts` | 重写为 `test/pg-writer.test.ts` | PgWriter 单元测试 |
| `test/local-store.test.ts` | 重写为 `test/pg-store.test.ts` | PgDataStore 测试 |
| `test/schema.test.ts` | 更新引用路径 | schema 类型定义还在，引用路径更新 |
| `test/sync-manager.test.ts` | 小幅修改 | mock 对象从 `DuckDBWriter` 改为 `DbWriter` |
| `test/sync-manager-auto.test.ts` | 小幅修改 | 同上 |
| `ai-orchestrator/.../admin.test.ts` | 更新 mock | DuckDB → PG 健康检查路径 |
| `schema.test.ts` | 无需改动 | 测试 schema 解析逻辑，与数据库无关 |
| `sync-eligibility.test.ts` | 无需改动 | 无 DB 交互 |
| `sync-state.test.ts` | 无需改动 | JSON 文件，非 DuckDB |
| `config.test.ts` | 无需改动 | 配置解析 |

### 7.3 CI 配置

```yaml
# .github/workflows/test.yml（或等效 CI 配置）
services:
  postgres:
    image: timescale/timescaledb:latest-pg17
    env:
      POSTGRES_DB: edgeloop_test
      POSTGRES_USER: ta
      POSTGRES_PASSWORD: ta_dev
    options: >-
      --health-cmd pg_isready
      --health-interval 10s
      --health-timeout 5s
      --health-retries 5
    ports:
      - 5432:5432
```

---

## 8. 回退计划

每一阶段都有清晰的回退路径：

| 阶段 | 回退方式 | 影响 |
|------|---------|------|
| Phase 1 | 设置 `DB_KIND=duckdb`，切回 DuckDB 写入 | 零影响，DuckDB 写入路径完整保留 |
| Phase 2 | 注入 `LocalDataStore` 替代 `PgDataStore` | 零影响，接口完全对齐 |
| Phase 3 | 保留 DuckDB 的 `.duckdb` 文件不动，不删代码 | 数据文件不删除即可回退 |

**回退触发条件：** 任一阶段出现数据不一致、性能劣化超过 30%、或阻塞性 Bug 在 24 小时内无法修复。

---

## 9. 风险与缓解

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|---------|
| 迁移后查询性能下降 | 低 | 中 | Phase 2 对比验证；为 TIMESTAMP 列加索引；TimescaleDB 空间索引自动优化 |
| 现有 DuckDB 数据迁移丢失 | 低 | 高 | 迁移脚本只读源库；迁移完成后对比行数校验；`.duckdb` 文件在 Phase 3 之前不删除 |
| 开发环境 PG 配置不一致 | 中 | 低 | Docker Compose 锁定版本；`healthcheck` 确保就绪后执行迁移 |
| `postgres.js` 驱动不兼容 | 低 | 中 | 可在 Phase 1 开始时切换为 `pg`（接口一致，仅驱动层差异） |

---

## 10. 未来展望

### 迁移完成后，架构具备的扩展能力

1. **实时行情写入** — ws-subscription 进程通过连接池持续写入 tick/kline 数据
2. **Continuous Aggregate** — 无需定时任务，自动维护多粒度 K 线
3. **交易记录与打分** — 用 JSONB 字段存储半结构化的打分数据，JOIN 关系表
4. **数据归档** — TimescaleDB 压缩策略自动压缩 6 个月前的旧分区数据
5. **读写分离** — 后期如有性能需求，可配置 PG 主从，写入走主库，查询走从库

### 当前不做的范围

| 项目 | 原因 |
|------|------|
| TimescaleDB Continuous Aggregate | 当前 sync-engine 已经处理了多周期同步，不需要立即替换 |
| 连接池调优 | 在出现性能问题之前，用默认值 |
| 读写分离/主从 | 当前只有一个进程写入，不需要 |
| 部署方案（K8s/RDS/etc） | 用户指定后期再考虑 |
| ORM 引入 | 当前查询模式简单，裸 SQL 足够；未来交易记录模块可引入 Drizzle ORM |
