# @hon/trading-agents/scanner

交易扫描器后端服务。基于 Fastify，通过 `LocalDataStore`（DuckDB）或 `PgDataStore`（PostgreSQL+TimescaleDB）读取 K 线数据，对每个标的顺序执行规则（AND 逻辑），返回全部规则通过的标的列表。通过 `DB_KIND` 环境变量切换数据后端。

## 快速开始

```bash
# 默认 DuckDB 后端
pnpm --filter @hon/trading-agents/scanner dev

# PostgreSQL + TimescaleDB 后端（需先启动 PG 容器）
DB_KIND=postgresql DATABASE_URL=postgres://ta:ta_dev@localhost:5432/trading_agents \
  pnpm --filter @hon/trading-agents/scanner dev

# 执行扫描（需服务运行中）
curl -X POST http://localhost:3000/scan \
  -H 'Content-Type: application/json' \
  -d '{
    "source": "tickflow",
    "symbols": ["OKX:BTC-USDT-SWAP"],
    "interval": "1h",
    "from": 1718000000000,
    "to": 1718200000000,
    "rules": [{ "type": "rsi", "params": { "period": 14 } }]
  }'

# 扫描全部标的（SSE 流式推送）
curl -N -X POST http://localhost:3000/api/scan-all \
  -H 'Content-Type: application/json' \
  -d '{"source": "tickflow", "ruleType": "rsi"}'

# 获取可用规则列表
curl http://localhost:3000/api/rules
```

### 程序化使用

```ts
import { performScan } from '@hon/trading-agents/scanner'
import { LocalDataStore, PgDataStore } from '@hon/trading-agents/market-data'

// DuckDB 后端
const store = new LocalDataStore('data/market-data-sync/kline.db')

// 或 PG 后端
// const store = new PgDataStore('postgres://ta:ta_dev@localhost:5432/trading_agents')

const result = await performScan(store, {
  symbols: ['OKX:BTC-USDT-SWAP', 'OKX:ETH-USDT-SWAP'],
  interval: '1h',
  from: Date.now() - 86400000 * 7,
  to: Date.now(),
  rules: [{ type: 'volume_spike', params: { multiplier: 2 } }],
})
console.log(`匹配 ${result.matched.length} 个标的`)
```

## API 概览

### 服务端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查（返回 `{ status, timestamp }`） |
| `POST` | `/scan` | 扫描指定标的列表 |
| `POST` | `/api/scan-all` | 扫描全部标的（SSE 流式推送进度） |
| `GET` | `/api/rules` | 获取所有已注册规则的元数据 |
| `GET` | `/` | 挂载前端静态文件（可选） |

### `performScan(store, request)`

核心扫描函数。对每个 symbol 从数据存储拉取历史 K 线，顺序执行所有规则（AND），返回全部通过的标的。`store` 支持 `LocalDataStore | PgDataStore` union 类型。

| 参数 | 类型 | 说明 |
|------|------|------|
| `store` | `LocalDataStore \| PgDataStore` | 数据读取入口（DuckDB 或 PG） |
| `request.symbols` | `string[]` | 待扫描的交易对列表 |
| `request.interval` | `string` | K 线周期（`'1m'`, `'5m'`, `'1h'`, `'1D'` 等） |
| `request.from` | `number` | 起始时间戳 (Unix ms) |
| `request.to` | `number` | 截止时间戳 (Unix ms) |
| `request.rules` | `ScanRuleConfig[]` | 规则列表（AND 条件） |

返回 `{ matched: MatchedSymbol[] }`。

### `performScanStreamed(store, request, emitter)`

带 SSE 进度推送的扫描函数，每处理完一个 symbol 回调一次进度。

| 参数 | 说明 |
|------|------|
| `emitter.onProgress(progress)` | 进度回调（`scanned`, `total`, `matched`, `percent`） |
| `emitter.onMatched(symbol)` | 匹配标的回调 |

### 规则注册

```ts
import { registerRule, getRule, ruleRegistry } from '@hon/trading-agents/scanner'
```

内置 7 条规则：
| 规则 ID | 类型 | 说明 |
|---------|------|------|
| `volume_spike` | 量价 | 放量检测（成交量超过均值的 N 倍） |
| `ma_cross` | 趋势 | 均线交叉（快线上穿慢线） |
| `breakout` | 价格行为 | 突破前 N 根 K 线最高点 |
| `rsi` | 震荡 | RSI 超买/超卖区间 |
| `macd` | 趋势 | MACD 金叉/死叉 |
| `bollinger` | 波动 | 价格触及布林带上下轨 |
| `stochastic` | 震荡 | 随机指标超买/超卖 |

## 关联文档

- [扫描器设计与实现规范](../../../openspec/specs/strategy-signal--scanner/spec.md)
- [PostgreSQL + TimescaleDB 迁移设计 §6.2](../../../openspec/specs/global/postgresql-timescaledb-migration.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
