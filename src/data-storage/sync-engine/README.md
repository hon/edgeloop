# @hon/edgeloop-market-data-sync

历史数据同步引擎。通过 `OkxAdapter` / `TickFlowAdapter` / `PytdxAdapter` / `MootdxAdapter` 从各平台 API 拉取 K 线数据，通过 `Writer`（实现 `DbWriter` 接口）写入 PostgreSQL + TimescaleDB，供消费者（Scanner 等）通过 `PgDataStore` 读取。

## 快速开始

### CLI 使用

> 前置条件：环境变量 `DATABASE_URL` 为必填（无源码内默认值），缺失时 CLI 报错并以非零状态退出。

```bash
# 自动同步（按配置的间隔增量同步）
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --auto

# 全量回填同步
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange OKX --full

# 通过 pytdx 同步 A 股日线（全量回填，需先 pip install pytdx）
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange PYTDX --full
# 通过 mootdx 同步 A 股日线（全量回填，需先 pip install 'mootdx[all]'）
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --exchange MOOTDX --full

# 查看同步状态
npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts --status
```

> CLI 会自动在 `data/market-data-sync/logs/` 下创建日志文件，无需手动重定向。
> 日志命名：`sync-{exchange}-{YYYY-MM-DD}-{HHmmss}-{类型}.log`，类型为 `full` / `incremental` / `manual`。

### 程序化使用

```ts
import { SyncManager, SyncStateManager, Writer, loadConfig, OkxAdapter } from '@hon/edgeloop-market-data-sync'

SyncManager.registerSource('OKX', () => new OkxAdapter({
  apiKey: process.env.OKX_API_KEY,
  secretKey: process.env.OKX_SECRET_KEY,
  passphrase: process.env.OKX_PASSPHRASE,
}))

const config = loadConfig('data/market-data-sync/sync.config.json')
const state = new SyncStateManager('data/market-data-sync/sync.state.json')
const pg = new Writer(process.env.DATABASE_URL!)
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

### 交易归档（archive 子模块）

> 本地交易数据归档（ADR-005）：将交易引擎的成交/订单明细同步到 PG（`trade_fills` / `trade_orders`）。

| 导出 | 说明 |
|------|------|
| `ArchiveService` | 归档服务，复用 `Writer` 的 PG 连接；`resolveInstrumentId()` 解析/upsert `instruments` 保证 FK 不悬空 |
| `ArchiveService.syncFills(client, now?)` | 拉取最近 2 天成交 → 映射 12 列 → `ON CONFLICT DO NOTHING` 幂等写入 `trade_fills`，返回实际写入行数 |
| `ArchiveService.syncOrders(client, now?)` | 拉取历史订单 → 映射 18 列 → `ON CONFLICT DO UPDATE` 幂等更新 `trade_orders` 状态，返回实际写入行数 |
| `parseInstrument(instId)` | 将 OKX `instId`（如 `PUMP-USDT-SWAP`）解析为 `{ exchange, symbol, marketType, instrumentType }` |
| `TradingEngineArchiveClient` | gRPC 客户端封装（`getFills` / `getOrdersHistory` / `close`），连接交易引擎归档接口 |

详见 [`src/archive/README.md`](./src/archive/README.md)。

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
| `insertInstruments(rows)` | 批量插入标的元数据（`instruments`） |
| `getMaxTimestamp(exchange, symbol, interval)` | 查询指定标的指定周期在 DB 中的最大 `timestamp_start`（Unix ms），无数据返回 `null`。**增量同步的进度真相源**——`SyncManager.syncSymbol` 改用此方法替代 `state.getLastTimestamp`，避免 state 文件与 PG 漂移（详见 [BUG-006](../../../knowledge/bugs/pattern-index.md#bug-006状态真相源与持久化层分离导致漂移)） |
| `close()` | 释放数据库连接 |

`SyncManager` 通过 `DbWriter` 接口注入，当前唯实现为 `Writer`。

### `Writer` ← 实现 `DbWriter`

> PostgreSQL + TimescaleDB 写入器，基于 `postgres.js`。支持批量写入（`postgres.js` 多行 VALUES）、`ON CONFLICT DO NOTHING` 幂等、camelCase→snake_case 字段名映射、连接重试（5 次）。

| 方法 | 说明 |
|------|------|
| `constructor(connectionString)` | 传入 PG 连接串（如 `postgres://ta:ta_dev@localhost:5432/edgeloop`），内部自动连接就绪检查 |
| `initialize()` | 按文件名升序扫描 `migrations/` 目录并依次执行所有 `.sql`（含 Hypertable 分区创建），幂等建表 |
| `close()` | 调用 `sql.end()` 释放连接 |

### 数据源适配器

| 类 | 说明 | 数据类型 | 通信方式 |
|----|------|---------|---------|
| `OkxAdapter` | OKX 加密货币 API 适配器，支持代理隧道 | `CryptoRawRow` | HTTP |
| `TickFlowAdapter` | TickFlow A 股 API 适配器，支持批量查询 | `ARawRow` | HTTP |
| `PytdxAdapter` | pytdx 直连通达信行情服务器，支持 1h 周期 | `ARawRow` | Python 子进程 (NDJSON) |
| `MootdxAdapter` | mootdx 直连通达信行情服务器（pytdx 继任者），内置多服务器自动发现 | `ARawRow` | Python 子进程 (NDJSON) |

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
| `sync:fills` | 归档同步：跑一次 `syncFills`（最近 2 天成交 → `trade_fills`），供 cron 调用 |
| `sync:orders` | 归档同步：跑一次 `syncOrders`（最近 30 天订单 → `trade_orders`），供 cron 调用 |
| `sync:server` | 归档同步触发服务：常驻监听 `POST /trigger`，承接前端 best-effort 触发（端口 `ARCHIVE_SYNC_PORT`，默认 3100） |

## 交易归档同步触发（ADR-005 2D）

归档同步有两条触发路径，保证 `trade_fills` 在 2 天窗口内必同步：

1. **常驻 cron（主路径）**：由外部编排周期调用 `sync:fills`（建议每小时）/ `sync:orders`（建议每日）。

   ```bash
   # 每小时同步成交明细
   0 * * * * npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts sync:fills
   # 每日同步历史订单
   0 0 * * * npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts sync:orders
   ```

2. **页面访问 best-effort（补充）**：启动 `sync:server` 常驻进程，前端在访问交易记录 / 台账页时经 `/api/archive-sync/trigger` 触发一次同步（同 session 去重）。

   ```bash
   # 启动触发服务（端口 ARCHIVE_SYNC_PORT，默认 3100）
   ARCHIVE_SYNC_PORT=3100 npx --package=tsx tsx src/data-storage/sync-engine/src/cli.ts sync:server
   ```

> **部署提示**：生产环境网关需将 `/api/archive-sync/*` 路由到 `sync:server` 端口（开发环境由 `src/apps/crypto/web/vite.config.ts` 的 proxy 转发）。频率限制由 `ArchiveService` 进程内计数器负责（默认 600/分钟，超阈值抛错记日志不崩溃）。

## PostgreSQL + TimescaleDB

> **迁移已全部完成**（2026-06-19）：Phase 0（Schema 预验证）→ Phase 1（Writer 写入端）→ Phase 2（PgDataStore 读取端）→ Phase 3（移除 DuckDB）。PG 是唯一存储后端。

```bash
# 启动 PG 环境
pnpm db:up

# 同步数据
pnpm sync

# 停止 PG 环境
pnpm db:down

# 重置 PG 环境（清除数据卷）
pnpm db:reset

# 仅执行迁移（手动）
pnpm db:migrate
```

迁移 SQL 位于 `migrations/` 目录，按文件名升序（`000-users` → `001-` → `002-` → `003-` → …）依次自动执行，`db:reset` 后全部表（含 `users`、`instruments` 真相源表）自动重建。完整迁移计划见关联文档。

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
| 同步状态 | `data/market-data-sync/sync.state.json` | 仅用于**管理后台展示统计**（行数、最后同步时间显示），**不参与增量同步进度决策** |
| 同步配置 | `data/market-data-sync/sync.config.json` | 交易所启用开关、周期、限流参数 |

> **重要变更**（2026-06-23，db-driven-sync-state）：增量同步的 `from` 时间戳不再从 `sync.state.json` 读取，而是通过 `DbWriter.getMaxTimestamp()` 从 PG 直接查询（`SELECT MAX(timestamp_start)`）。state 文件**继续写入**但**仅作展示缓存**。这避免了 state 文件与 PG 之间的进度漂移（详见 [lesson-021](../../../knowledge/lessons/lesson-021-single-source-of-truth-for-sync-state.md) 和 [BUG-006](../../../knowledge/bugs/pattern-index.md#bug-006状态真相源与持久化层分离导致漂移)）。
>
> 行为差异：
> - **全量回填前**不再需要手动删除状态文件——`getMaxTimestamp` 在 PG 无数据时返回 `null`，`?? 0` 后自动从 0 开始
> - **PG 重置后自动重新全量**——`docker compose down -v` 清空数据卷后，重启时 PG 无数据，自动从 0 开始
> - **中断恢复从断点继续**——未处理的 symbol 仍是 PG 最新时间戳，重启后正确从断点继续
> - **个别失败不再永久跳过**——错误处理只标记当次失败，不污染进度真相源
>
> 管理后台后续可单独改造为查 PG 实时统计（`COUNT(*)` + `MAX(timestamp_start)`），进一步消除 state 文件依赖。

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
- [DB 驱动的同步状态规范](../../../openspec/changes/archive/2026-06-23-db-driven-sync-state/specs/data-storage--sync-engine--db-driven-sync/spec.md) — 增量进度真相源从 `sync.state.json` 迁移到 PG（`DbWriter.getMaxTimestamp`）
- [Schema 集中管理规范](../../../openspec/specs/data-storage--sync-engine--schema-centralization/spec.md)
- [分页同步规范](../../../openspec/specs/data-storage--sync-engine--pagination/spec.md)
- [标的过滤规范](../../../openspec/specs/data-storage--sync-engine--symbol-filter/spec.md)
- [pytdx 数据源规范](../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md)
- [数据管道重构设计](../../../openspec/specs/global/data-pipeline-restructure.md)
- [PostgreSQL + TimescaleDB 迁移设计](../../../openspec/specs/global/postgresql-timescaledb-migration.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
- [迁移 SQL 目录](migrations/)
