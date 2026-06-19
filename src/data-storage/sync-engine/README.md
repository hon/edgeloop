# @hon/trading-agents/market-data-sync

历史数据同步引擎。通过 `OkxAdapter` / `TickFlowAdapter` / `PytdxAdapter` 从各平台 API 拉取 K 线数据，通过 `DbWriter` 接口写入 DuckDB 或 PostgreSQL + TimescaleDB（双写过渡中），供消费者（Scanner 等）通过 `LocalDataStore` 读取。

## 快速开始

### CLI 使用

```bash
# 自动同步（按配置的间隔增量同步）
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --auto

# 全量回填同步
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange OKX --full

# 通过 pytdx 同步 A 股日线（全量回填，需先 pip install pytdx）
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange PYTDX --full

# 查看同步状态
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --status
```

> CLI 会自动在 `data/market-data-sync/logs/` 下创建日志文件，无需手动重定向。
> 日志命名：`sync-{exchange}-{YYYY-MM-DD}-{HHmmss}-{类型}.log`，类型为 `full` / `incremental` / `manual`。

### 程序化使用

#### DuckDB 模式（默认）

```ts
import { SyncManager, SyncStateManager, DuckDBWriter, loadConfig, OkxAdapter } from '@hon/trading-agents/market-data-sync'

// 1. 注册数据源
SyncManager.registerSource('OKX', () => new OkxAdapter({
  apiKey: process.env.OKX_API_KEY,
  secretKey: process.env.OKX_SECRET_KEY,
  passphrase: process.env.OKX_PASSPHRASE,
}))

// 2. 初始化
const config = loadConfig('data/market-data-sync/sync.config.json')
const state = new SyncStateManager('data/market-data-sync/sync.state.json')
const db = new DuckDBWriter('data/market-data-sync/kline.db')
await db.initialize()

// 3. 执行同步
const manager = new SyncManager(config, state, db)
const reports = await manager.run('OKX', '1h', ['BTC-USDT'])
```

#### PostgreSQL 模式（Phase 1+，需先 `pnpm db:up`）

```ts
import { SyncManager, SyncStateManager, PgWriter, loadConfig, OkxAdapter } from '@hon/trading-agents/market-data-sync'

SyncManager.registerSource('OKX', () => new OkxAdapter({ /* ... */ }))

const config = loadConfig('data/market-data-sync/sync.config.json')
const state = new SyncStateManager('data/market-data-sync/sync.state.json')
const pg = new PgWriter(process.env.DATABASE_URL!)
await pg.initialize() // 自动建表 + 连接重试

const manager = new SyncManager(config, state, pg)
const reports = await manager.run('OKX', '1h', ['BTC-USDT'])
```

## API 概览

### `SyncManager`

同步编排入口。管理数据源注册、同步执行、状态追踪。

| 方法 | 说明 |
|------|------|
| `run(exchange?, interval?, symbols?, full?)` | 执行同步，支持按交易所/周期/标的过滤，`full=true` 全量回填 |
| `runAuto(exchange?, symbols?)` | 自动同步模式，按同步间隔配置判断是否需要同步 |
| `registerSource(exchange, factory)` | **静态方法** — 注册数据源适配器工厂 |

### `SyncStateManager`

持久化同步进度追踪。以 JSON 文件记录每个 (exchange, symbol, interval) 的最后同步时间戳。

| 方法 | 说明 |
|------|------|
| `getLastTimestamp(exchange, symbol, interval)` | 获取最后同步时间戳（未同步返回 0） |
| `updateSession(exchange, symbol, interval, lastTimestamp, rowsAdded)` | 更新同步进度 |
| `resetSession(exchange, symbol, interval)` | 重置某个会话（供重新回填使用） |
| `save()` | 将状态写入磁盘 |
| `getEarliestIntervalSync(exchange, interval)` | 获取某交易所某周期最早的同步时间戳 |

### `DbWriter` 接口（抽象层）

> 定义写入端的统一契约，`SyncManager` 通过此接口解耦具体存储实现。

| 方法 | 说明 |
|------|------|
| `initialize()` | 执行建表迁移，确保 Schema 就绪 |
| `insertCrypto(rows)` | 批量插入加密货币 K 线（`kline_crypto`） |
| `insertAStock(rows)` | 批量插入 A 股 K 线（`kline_a`） |
| `insertAdjustFactor(rows)` | 批量插入复权因子（`adjust_factor_a`） |
| `insertStockInfo(rows)` | 批量插入股票基本信息（`stock_info`） |
| `insertPytdxFinancial(rows)` | 批量插入通达信财务数据（`pytdx_financial`） |
| `insertPytdxXdxr(rows)` | 批量插入除权除息数据（`pytdx_xdxr`） |
| `insertPytdxCategory(rows)` | 批量插入通达信分类数据（`pytdx_category`） |
| `close()` | 释放数据库连接 |

类型：`DbWriterKind = 'duckdb' \| 'postgresql'`

### `PgWriter` ← 实现 `DbWriter`

> PostgreSQL + TimescaleDB 写入器，基于 `postgres.js`。支持批量写入（`postgres.js` 多行 VALUES）、`ON CONFLICT DO NOTHING` 幂等、camelCase→snake_case 字段名映射、连接重试（5 次）。

| 方法 | 说明 |
|------|------|
| `constructor(connectionString)` | 传入 PG 连接串（如 `postgres://ta:ta_dev@localhost:5432/trading_agents`），内部自动连接就绪检查 |
| `initialize()` | 执行 `migrations/001-init.sql`，含 Hypertable 分区创建 |
| `close()` | 调用 `sql.end()` 释放连接 |

### `DuckDBWriter` ← 实现 `DbWriter`

DuckDB 数据库写入器。初始化表结构、批量插入 K 线数据。

| 方法 | 说明 |
|------|------|
| `constructor(dbPath)` | 传入 `.duckdb` 文件路径 |
| `initialize()` | 建表（kline_crypto, kline_a, adjust_factor_a, stock_info） + 自动 schema 迁移 |
| `insertCrypto(rows)` | 批量插入加密货币 K 线（逐行 try-catch 跳过 UNIQUE 冲突） |
| `insertAStock(rows)` | 批量插入 A 股 K 线 |
| `insertAdjustFactor(rows)` | 批量插入复权因子 |
| `insertStockInfo(rows)` | 批量插入股票基本信息 |
| `insertPytdxFinancial(rows)` | 批量插入通达信财务数据 |
| `insertPytdxXdxr(rows)` | 批量插入除权除息数据 |
| `insertPytdxCategory(rows)` | 批量插入通达信分类数据 |
| `close()` | 释放 DuckDB 连接 |

### `DuckDBWriter`（旧版）

> ⚠️ 已适配 `DbWriter` 接口，原有方法继续可用，但推荐通过 `DbWriter` 接口使用。

### 数据源适配器

| 类 | 说明 | 数据类型 | 通信方式 |
|----|------|---------|---------|
| `OkxAdapter` | OKX 加密货币 API 适配器，支持代理隧道 | `CryptoRawRow` | HTTP |
| `TickFlowAdapter` | TickFlow A 股 API 适配器，支持批量查询 | `ARawRow` | HTTP |
| `PytdxAdapter` | pytdx 直连通达信行情服务器，支持 1h 周期 | `ARawRow` | Python 子进程 (NDJSON) |

实现自定义数据源：实现 `SyncSource` 接口（`connect`, `fetchSymbols`, `fetchKlines`），通过 `SyncManager.registerSource()` 注册。

### 同步资格判断

| 函数 | 说明 |
|------|------|
| `isSyncEligible(interval, lastSyncTime, now, options?)` | 判断指定周期是否需要同步 |
| `getEligibleIntervals(intervals, stateGetter, now, optionsMap?)` | 获取当前所有待同步的周期（按周期大小排序） |
| `parseIntervalToMs(interval)` | 将周期字符串 ('1h', '1D', '1W') 转换为毫秒数 |

### 配置类型

配置以 JSON 文件形式提供，通过 `loadConfig(path)` 加载：

```json
{
  "exchanges": {
    "OKX": {
      "enabled": true,
      "intervals": ["1h", "4h", "1D"],
      "symbols": "all",
      "backfill": { "batchSize": 100, "maxConcurrent": 5 },
      "autoSync": { "enabled": true, "minIntervalMs": { "1h": 3600000 } }
    }
  }
}
```

- `SyncConfig` — 顶层配置
- `ExchangeConfig` — 交易所配置（enabled, intervals, symbols, backfill, autoSync）
- `AutoSyncConfig` — 自动同步配置（enabled, minIntervalMs, marketType）

## CLI 命令

| 命令 | 说明 |
|------|------|
| `--exchange <name>` | 只同步指定交易所 |
| `--interval <period>` | 只同步指定周期 |
| `--symbol <id>` | 只同步指定标的（可多次传入） |
| `--full` | 全量回填，忽略增量状态 |
| `--status` | 查看同步状态 |
| `--auto` | 自动同步模式 |

## PostgreSQL + TimescaleDB 迁移（进行中）

> **Phase 0 已完成**（2026-06-19）：Docker Compose 容器、7 表 PG DDL（含 Hypertable）、验证脚本。
> **Phase 1 已完成**（2026-06-19）：`DbWriter` 接口、`PgWriter`（postgres.js 批量写入 + 连接重试）、`DB_KIND` 路由、DuckDBWriter 接口适配。
> **Phase 2** 将实现 `PgDataStore` 和 Scanner 读取端切换。

```bash
# 启动 PG 环境
pnpm db:up

# 使用 PG 模式同步
DB_KIND=postgresql npx tsx src/data-storage/sync-engine/src/cli.ts --auto

# 使用 DuckDB 模式同步（默认，不变）
npx tsx src/data-storage/sync-engine/src/cli.ts --auto

# 停止 PG 环境
pnpm db:down

# 重置 PG 环境（清除数据卷）
pnpm db:reset

# 仅执行迁移（手动）
pnpm db:migrate
```

迁移 SQL 位于 `migrations/001-init.sql`，完整迁移计划见关联文档。

## 操作注意事项

### ⚠️ 核心规则：数据源隔离

> **不同数据源的数据严禁混用。** 同一只股票同一根 K 线，不同数据源的数值也可能有细微差异（精度、含权/不含权、撮合口径等）。
>
> 同步时只操作自己 `data_source` 对应的行，永不跨源覆盖。查询时必须指定数据源。

当前系统通过 `kline_a` 表的 `data_source` 字段 + `INSERT OR IGNORE` 的唯一键 `(instrument_id, interval, date_closed, data_source)` 保证隔离。

### ⚠️ 过滤规则一致性

TICKFLOW 和 PYTDX 使用完全相同的过滤规则（定义在 `cli.ts`）：

```ts
{ codePrefixes: ['3', '6', '0'], excludeNamePatterns: ['ST'] }
// 3 = 创业板, 6 = 上证, 0 = 深证; 排除 ST
```

**修改一处时，必须同步修改另一处。** 否则两个源的数据集会不一致。

### PYTDX 注意事项

| 注意点 | 说明 |
|--------|------|
| **TDX 主站可达性** | 原始列表的 4 个 IP 已失效，`180.153.18.170:7709` 是当前可用主站（直连） |
| **SOCKS5 代理** | 某些网络环境下可能需要。设环境变量 `SOCKS_PROXY=127.0.0.1:50890` 启用 |
| **分页限制** | 单次 `get_security_bars` 最多 800 条，超过返回空。fetcher 已实现自动分页 |
| **GBK 编码** | 证券列表中的名称用 GBK 编码，个别含非法字节。fetcher 已打补丁 `errors="replace"` |
| **证券列表误码** | `get_security_list` 的 parseResponse 已替换为兼容版本，避免整体解析失败 |
| **日期解析** | pytdx 返回 `'2026-06-08 15:00'` 格式，mappers.ts 的 `toISODateTime()` 正确转为 ISO |

### 状态文件

| 文件 | 路径 | 说明 |
|------|------|------|
| 同步状态 | `data/market-data-sync/sync.state.json` | 追踪每个 (exchange, symbol, interval) 的同步进度 |
| DuckDB 数据库 | `data/market-data-sync/kline.db` | 所有 K 线数据 |
| 同步配置 | `data/market-data-sync/sync.config.json` | 交易所启用开关、周期、限流参数 |

全量回填前删除状态文件可让同步从最早时间开始。

### 安全操作

```bash
# 后台运行（日志自动写入 data/market-data-sync/logs/）
nohup npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange PYTDX --full &

# 实时查看进度（从启动输出的日志路径中取文件名）
tail -f data/market-data-sync/logs/sync-PYTDX-*.log

# 安全停止
pkill -f "cli.ts.*PYTDX"    # 只停 PYTDX
pkill -f "sync-engine"       # 停全部

# 查看所有历史同步日志
ls -lh data/market-data-sync/logs/
```

### 日志文件

| 文件 | 路径 | 说明 |
|------|------|------|
| 当前运行日志 | `data/market-data-sync/logs/sync-{exchange}-{日期}-{时间}-{类型}.log` | CLI 自动创建，每次运行一个文件 |
| 历史日志 | `data/market-data-sync/logs/` | 保留所有历史同步记录，按文件名区分 |

查看日志：`tail -f data/market-data-sync/logs/sync-{exchange}-*.log`

### 常见问题

| 现象 | 原因 | 解决 |
|------|------|------|
| 进度推进但"已插 0 行" | `timestampStart` 为 NaN（日期解析失败） | 检查 `mappers.ts` 的 `toISODateTime` |
| Python 子进程返回空 | `count` 参数超过 800 | fetcher 已自动分页，检查 `MAX_BARS_PER_PAGE` |
| 连接超时 | TDX 主站不可达 | 主站列表已配优先顺序和容错 |
| 证券列表解析失败 | GBK 非法字节 | fetcher 已打补丁 |

## 关联文档

- [SyncSource 适配器规范](../../../openspec/specs/data-storage--sync-engine--adapters/spec.md)
- [自动同步规范](../../../openspec/specs/data-storage--sync-engine--auto-sync/spec.md)
- [Schema 集中管理规范](../../../openspec/specs/data-storage--sync-engine--schema-centralization/spec.md)
- [分页同步规范](../../../openspec/specs/data-storage--sync-engine--pagination/spec.md)
- [标的过滤规范](../../../openspec/specs/data-storage--sync-engine--symbol-filter/spec.md)
- [pytdx 数据源规范](../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md)
- [数据管道重构设计](../../../openspec/specs/global/data-pipeline-restructure.md)
- [PostgreSQL + TimescaleDB 迁移设计](../../../openspec/specs/global/postgresql-timescaledb-migration.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
- [迁移 SQL](../src/data-storage/sync-engine/migrations/001-init.sql)
