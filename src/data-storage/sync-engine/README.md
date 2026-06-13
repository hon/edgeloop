# @hon/trading-agents/market-data-sync

历史数据同步引擎。通过 `OkxAdapter` / `TickFlowAdapter` / `PytdxAdapter` 从各平台 API 拉取 K 线数据，写入本地 DuckDB，供消费者（Scanner 等）通过 `LocalDataStore` 读取。

## 快速开始

### CLI 使用

```bash
# 自动同步（按配置的间隔增量同步）
pnpm --filter @hon/trading-agents/market-data-sync exec node dist/cli.js --auto

# 全量回填同步
pnpm --filter @hon/trading-agents/market-data-sync exec node dist/cli.js --exchange OKX --full

# 通过 pytdx 同步 A 股日线（全量回填，需先 pip install pytdx）
pnpm --filter @hon/trading-agents/market-data-sync exec node dist/cli.js --exchange PYTDX --full

# 查看同步状态
pnpm --filter @hon/trading-agents/market-data-sync exec node dist/cli.js --status
```

### 程序化使用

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

// 4. 查看结果
for (const report of reports) {
  console.log(`[${report.exchange}] 插入 ${report.totalRowsInserted} 行`)
}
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

### `DuckDBWriter`

DuckDB 数据库写入器。初始化表结构、批量插入 K 线数据。

| 方法 | 说明 |
|------|------|
| `initialize()` | 建表（kline_crypto, kline_a, adjust_factor_a, stock_info） |
| `insertCrypto(rows)` | 批量插入加密货币 K 线 |
| `insertAStock(rows)` | 批量插入 A 股 K 线 |
| `close()` | 释放数据库连接 |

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

## 关联文档

- [SyncSource 适配器规范](../../../openspec/specs/data-storage--sync-engine--adapters/spec.md)
- [自动同步规范](../../../openspec/specs/data-storage--sync-engine--auto-sync/spec.md)
- [Schema 集中管理规范](../../../openspec/specs/data-storage--sync-engine--schema-centralization/spec.md)
- [分页同步规范](../../../openspec/specs/data-storage--sync-engine--pagination/spec.md)
- [标的过滤规范](../../../openspec/specs/data-storage--sync-engine--symbol-filter/spec.md)
- [pytdx 数据源规范](../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md)
- [数据管道重构设计](../../../openspec/specs/global/data-pipeline-restructure.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
