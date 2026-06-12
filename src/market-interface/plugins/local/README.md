# @hon/trading-agents/market-data-local

本地数据源插件。从 DuckDB 数据库文件中读取 K 线数据，而非远程 API。注册为 `local` 数据源后，Scanner 等上层模块可无感切换，无需修改消费逻辑。

## 快速开始

```ts
import { registry } from '@hon/trading-agents/market-data'
import { LocalDataSourcePlugin } from '@hon/trading-agents/market-data-local'

// 创建本地数据源插件，指定 DuckDB 文件路径
const plugin = new LocalDataSourcePlugin('data/market-data-sync/kline.db')

// 注册到系统
registry.register('local', plugin)

// 查询 OKX BTC 永续合约的历史 K 线
const source = registry.create('local', {})
const candles = await source.fetchHistorical({
  type: 'candle',
  symbol: 'OKX:BTC-USDT-SWAP',
  interval: '1h',
  from: 1700000000000,
  to: 1700086400000,
})
```

## API 概览

### `LocalDataSourcePlugin`

`DataSourcePlugin` 接口实现，`id = 'local'`。

- `constructor(dbPath: string)` — 指定 DuckDB 数据库文件路径（默认 `data/market-data-sync/kline.db`）
- `connect(config?)` — 打开 DuckDB 数据库连接
- `disconnect()` — 关闭数据库连接
- `availableSymbols()` — 从数据库中查询全部可用的标的（`kline_crypto` 和 `kline_a` 表去重）
- `fetchHistorical(query)` — 按时间范围查询历史 K 线，支持加密货币和 A 股两张表
- `subscribe()` — 不支持实时订阅（抛出错误）
- `unsubscribe()` — 空操作

### `LocalDb`

DuckDB 连接管理器，封装连接生命周期与 SQL 查询执行。

- `constructor(dbPath: string)` — 打开 DuckDB 数据库
- `query<T>(sql, ...params)` — 执行 SQL 查询（支持 prepared statement）
- `close()` — 关闭数据库连接

### 支持的数据表

| 表名 | 数据来源 | 说明 |
|------|----------|------|
| `kline_crypto` | OKX 同步 | 加密货币永续合约 K 线 |
| `kline_a` | TickFlow 同步 | A 股日 K 线 |

## 关联文档

- [市场数据包设计规范](../../../../openspec/specs/market-interface--data/spec.md)
- [同步引擎设计规范](../../../../openspec/specs/data-storage--sync-engine--pagination/spec.md)
