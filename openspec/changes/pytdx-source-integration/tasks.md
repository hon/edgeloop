# pytdx-source-integration 实施任务

> 基于 spec: `data-storage--sync-engine--pytdx-source` | 设计: `design.md`

---

## Phase 1: Schema 先行

### 1.1 更新 `kline_a` / `adjust_factor_a` / `stock_info` 建表 SQL

**上下文**：三张 Canonical 表需要在建表 SQL 中增加 `data_source` 列并更新 UNIQUE 约束。

**操作**：修改 `src/data-storage/sync-engine/src/sink/schema.ts`

将 `SCHEMA_SQL` 中的三张表定义替换为：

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
    fetched_at      TIMESTAMP       DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)
);

CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    date            DATE            NOT NULL,
    adj_factor      DECIMAL(20,8)   NOT NULL,
    UNIQUE (instrument_id, date, data_source)
);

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

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/schema.test.ts
```

---

### 1.2 更新 `A_STOCK_COLUMNS` 常量

**上下文**：`LocalDataStore` 通过 `A_STOCK_COLUMNS` 构造查询 SQL，新增 `data_source` 列后必须同步更新。

**操作**：修改同一文件 `src/data-storage/sync-engine/src/sink/schema.ts`

```typescript
export const A_STOCK_COLUMNS = [
  'instrument_id',
  'data_source',        // ← 新增
  'interval',
  'date_closed',
  'open',
  'high',
  'low',
  'close',
  'volume',
  'amount',
  'adjust_flag',
  'change_ratio',
  'turnover_rate',
  'trade_days',
  'fetched_at',
]
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/schema.test.ts
```

---

### 1.3 新增 Layer 2 Provider-Native 建表 SQL

**上下文**：在 `SCHEMA_SQL` 末尾追加三张 pytdx 专属表的建表语句。

**操作**：在 `SCHEMA_SQL` 常量末尾追加：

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

CREATE TABLE IF NOT EXISTS pytdx_xdxr (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    ex_date         DATE            NOT NULL,
    category        VARCHAR,
    fenghong_before DECIMAL(10,4),
    fenghong_after  DECIMAL(10,4),
    UNIQUE (instrument_id, ex_date, category)
);

CREATE TABLE IF NOT EXISTS pytdx_category (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    category_name   VARCHAR         NOT NULL,
    category_type   VARCHAR         NOT NULL DEFAULT 'industry',
    UNIQUE (instrument_id, category_name, category_type)
);
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/schema.test.ts
```

---

### 1.4 新增 `ARawRow.dataSource` 字段

**上下文**：`data_source` 列写入链路需要 `ARawRow` 携带该字段。

**操作**：修改 `src/data-storage/sync-engine/src/source/base.ts`

```typescript
/** A 股扩展字段 */
export interface ARawRow extends RawKlineRow {
  /** 日期（YYYY-MM-DD），A 股 K 线按日期而非时间戳索引 */
  dateClosed: string
  /** 成交额（元） */
  amount: number
  /** 复权标记 */
  adjustFlag: string
  /** 涨跌幅 */
  changeRatio: number | null
  /** 换手率 */
  turnoverRate: number | null
  /** 交易天数 */
  tradeDays: number | null
  /** 数据来源标识（新增），如 'TICKFLOW' / 'PYTDX' */
  dataSource: string
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit
```

---

### 1.5 更新 `DuckDBWriter.insertAStock()` 和 `AKlineRow` 类型

**上下文**：`db-writer.ts` 需要支持 `data_source` 列的写入。

**操作**：修改 `src/data-storage/sync-engine/src/sink/db-writer.ts`

**(a) 在 `AKlineRow` 接口中增加字段：**

```typescript
export interface AKlineRow {
  instrumentId: string
  dataSource: string     // ← 新增
  interval: string
  dateClosed: string
  open: number
  high: number
  low: number
  close: number
  volume: number
  amount: number
  adjustFlag: string
  changeRatio: number | null
  turnoverRate: number | null
  tradeDays: number | null
}
```

**(b) 更新 `insertAStock()` SQL 和 flat 映射：**

```typescript
async insertAStock(rows: AKlineRow[]): Promise<void> {
  if (rows.length === 0) return
  for (let i = 0; i < rows.length; i += DuckDBWriter.BATCH_SIZE) {
    const chunk = rows.slice(i, i + DuckDBWriter.BATCH_SIZE)
    const placeholders = chunk.map(() =>
      `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).join(',\n')

    const sql = `
      INSERT OR IGNORE INTO kline_a
        (instrument_id, data_source, "interval", date_closed,
         open, high, low, close, volume, amount,
         adjust_flag, change_ratio, turnover_rate, trade_days)
      VALUES ${placeholders}
    `
    const flat = chunk.flatMap(r => [
      r.instrumentId, r.dataSource, r.interval, r.dateClosed,
      r.open, r.high, r.low, r.close, r.volume, r.amount,
      r.adjustFlag, r.changeRatio, r.turnoverRate, r.tradeDays,
    ])
    await this.runRaw(sql, ...flat)
  }
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/db-writer.test.ts
```

---

### 1.6 更新 TickFlow mapper — 补充 `dataSource`

**上下文**：TickFlow 的 mapper 构造 `ARawRow` 时需要填充 `dataSource: 'TICKFLOW'`。

**操作**：修改 `src/data-storage/sync-engine/src/sources/tickflow/mappers.ts`

```typescript
export function compactKlineToRows(data: CompactKlineData, interval: string): ARawRow[] {
  const result: ARawRow[] = []
  for (let i = 0; i < data.timestamp.length; i++) {
    result.push({
      timestampStart: data.timestamp[i],
      dateClosed: new Date(data.timestamp[i]).toISOString().slice(0, 10),
      open: data.open[i],
      high: data.high[i],
      low: data.low[i],
      close: data.close[i],
      volume: data.volume[i],
      amount: data.amount?.[i] ?? 0,
      adjustFlag: 'none',
      changeRatio: null,
      turnoverRate: null,
      tradeDays: null,
      dataSource: 'TICKFLOW',   // ← 新增
    })
  }
  return result
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/tickflow-adapter.test.ts
```

---

### 1.7 更新 `SyncManager` 中 `ARawRow` → `AKlineRow` 映射

**上下文**：`sync-manager.ts` 在 `syncSymbol()` 和 `syncExchangeBatch()` 中将 `ARawRow` 转换为 `AKlineRow` 时，需要传递 `dataSource` 字段。

**操作**：修改 `src/data-storage/sync-engine/src/sync-manager.ts`

在 `syncSymbol()` 的 a-stock 分支更新的映射中添加 `dataSource`：

```typescript
const aRows: AKlineRow[] = (rawRows as ARawRow[]).map(r => ({
  instrumentId: symbol,
  dataSource: r.dataSource,     // ← 新增：从 ARawRow 透传
  interval,
  dateClosed: r.dateClosed,
  open: r.open, high: r.high, low: r.low, close: r.close,
  volume: r.volume, amount: r.amount ?? 0,
  adjustFlag: r.adjustFlag ?? 'none',
  changeRatio: r.changeRatio ?? null,
  turnoverRate: r.turnoverRate ?? null,
  tradeDays: r.tradeDays ?? null,
}))
```

`syncExchangeBatch()` 中的 a-stock 分支同样更新（两处保持一致）。

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec vitest run test/sync-manager.test.ts
```

---

### 1.8 更新 LocalDataStore — QueryOptions、路由、查询 SQL

**上下文**：消费者侧需要支持按 `dataSource` 过滤和 `PYTDX` 前缀路由。

**操作**：修改 `src/market-interface/data/src/local-store.ts`

**(a) QueryOptions 新增可选 dataSource：**

```typescript
export interface QueryOptions {
  symbol: string
  interval: Interval
  from: number
  to: number
  /** 可选：按数据源过滤。不传则返回所有源的数据 */
  dataSource?: string
}
```

**(b) 路由逻辑扩展：**

```typescript
/** A 股数据源的交易所标识集合 */
private static A_STOCK_EXCHANGES = new Set(['TICKFLOW', 'PYTDX'])

async query(options: QueryOptions): Promise<MarketDataEvent[]> {
  this.ensureOpen()
  const { exchange, pureSymbol } = this.parseSymbol(options.symbol)

  if (LocalDataStore.A_STOCK_EXCHANGES.has(exchange)) {
    return this.queryAKline(exchange, pureSymbol, options.interval, options.from, options.to, options.dataSource)
  }
  return this.queryCrypto(exchange || 'OKX', pureSymbol, options.interval, options.from, options.to)
}
```

**(c) `queryAKline` SQL 增加可选的 data_source 过滤：**

```typescript
private async queryAKline(
  exchange: string,
  symbol: string,
  intervalVal: Interval,
  from: number,
  to: number,
  dataSource?: string,
): Promise<MarketDataEvent[]> {
  const fromDate = new Date(from).toISOString().slice(0, 10)
  const toDate = new Date(to).toISOString().slice(0, 10)

  let sql = `SELECT date_closed, "interval", open, high, low, close, volume
     FROM kline_a
     WHERE instrument_id = $1 AND "interval" = $2
       AND date_closed >= $3 AND date_closed < $4`
  const params: unknown[] = [symbol, intervalVal, fromDate, toDate]

  if (dataSource) {
    sql += ` AND data_source = $${params.length + 1}`
    params.push(dataSource)
  }

  sql += ` ORDER BY date_closed`
  const rows = await this.runQuery<AStockRow>(sql, ...params)

  const now = Date.now()
  return rows.map(r => ({
    type: 'candle' as const,
    meta: {
      source: 'local',
      symbol: `${exchange}:${symbol}`,
      timestamp: new Date(r.date_closed).getTime(),
      receivedAt: now,
    },
    payload: {
      interval: r.interval as Interval,
      open: r.open, high: r.high, low: r.low, close: r.close,
      volume: r.volume,
    } satisfies Candle,
  }))
}
```

**(d) `getAvailableSymbols` 的 A 股查询支持 source 过滤：**

```typescript
if (!filter?.kind || filter.kind === 'a-stock') {
  let sql = `SELECT DISTINCT instrument_id FROM kline_a`
  const params: string[] = []
  if (filter?.source) {
    sql += ` WHERE data_source = $1`
    params.push(filter.source)
  }
  const aStock = await this.runQuery<{ instrument_id: string }>(sql, ...params)
  for (const r of aStock) {
    results.push({ exchange: filter?.source || 'TICKFLOW', base: r.instrument_id })
  }
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data exec npx tsc --noEmit
```

---

## Phase 2: pytdx adapter 核心链路

### 2.1 创建 `PytdxFetchError` 错误层级

**上下文**：定义结构化错误类型，使重试逻辑能够根据错误类型判断是否可恢复。

**操作**：创建 `src/data-storage/sync-engine/src/sources/pytdx/types.ts`

```typescript
/** pytdx 数据获取统一错误基类 */
export class PytdxFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxFetchError'
  }
}

/** 连接通达信服务器失败 — 可重试 */
export class PytdxConnectionError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxConnectionError'
  }
}

/** 子进程超时 — 可重试 */
export class PytdxTimeoutError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxTimeoutError'
  }
}

/** 返回数据格式异常 — 不可重试 */
export class PytdxDataError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxDataError'
  }
}

/** 子进程非零退出 — 需视 stderr 判断是否可重试 */
export class PytdxProcessError extends PytdxFetchError {
  readonly exitCode: number
  readonly stderr: string

  constructor(message: string, exitCode: number, stderr: string) {
    super(message)
    this.name = 'PytdxProcessError'
    this.exitCode = exitCode
    this.stderr = stderr
  }
}

/** Python 子进程输出的单条 K 线记录 */
export interface PytdxKlineRecord {
  code: string
  open: number
  high: number
  low: number
  close: number
  vol: number
  amount: number
  datetime: string
}

/** Python 子进程输出的证券信息 */
export interface PytdxSecurity {
  code: string
  name: string
  exchange: string
  listed_date?: string
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit --project tsconfig.json
```

---

### 2.2 创建 Python CLI 脚本 `fetcher.py`

**上下文**：封装 pytdx 调用，通过命令行参数控制行为，NDJSON 格式输出到 stdout。

**操作**：创建 `src/data-storage/sync-engine/src/sources/pytdx/fetcher.py`

```python
#!/usr/bin/env python3
"""pytdx 数据获取 CLI — 通过 stdout NDJSON 与 Node.js 子进程通信"""

import argparse
import json
import sys
from typing import Any

try:
    from pytdx.hq import TdxHq_API
except ImportError:
    print("错误: 请先安装 pytdx: pip install pytdx", file=sys.stderr)
    sys.exit(2)

# 通达信行情主站 IP 列表（优先连接第一个，失败则轮换）
TDX_HOSTS = [
    ("119.147.212.81", 7709),   # 深圳电信
    ("120.76.76.102", 7709),    # 阿里云深圳
    ("124.71.192.249", 7709),   # 上海
    ("47.103.40.46", 7709),     # 备用
]

DEFAULT_TIMEOUT = 30  # 秒


def connect_tdx() -> TdxHq_API:
    """连接通达信行情服务器，逐个 IP 尝试直到成功。"""
    api = TdxHq_API()
    for host, port in TDX_HOSTS:
        try:
            if api.connect(host, port, time_out=DEFAULT_TIMEOUT):
                return api
        except Exception:
            continue
    raise ConnectionError("无法连接到任何通达信行情服务器")


def fetch_kline(args: argparse.Namespace) -> None:
    """获取 K 线数据并以 NDJSON 格式输出。"""
    period_map = {
        "1m": 0, "5m": 1, "15m": 2, "30m": 3,
        "60m": 4, "1h": 4,
        "1d": 5, "day": 5,
        "1w": 6, "week": 6,
        "1M": 7, "month": 7,
    }
    period = period_map.get(args.period)
    if period is None:
        print(f"不支持的周期: {args.period}", file=sys.stderr)
        sys.exit(1)

    api = None
    try:
        api = connect_tdx()
        # pytdx 的 get_security_bars 参数: category, market, code, start, count
        # category: 4=日线 5=周线 6=月线 7=1m 8=5m 9=15m 10=30m 11=60m
        market = 1 if args.code.startswith("6") else 0  # 1=上交所, 0=深交所
        data = api.get_security_bars(period + 4, market, args.code, 0, args.count or 800)

        if not data:
            sys.exit(0)  # 无数据 = 正常退出

        for row in data:
            record: dict[str, Any] = {
                "code": str(row.get("code", args.code)),
                "open": float(row["open"]),
                "high": float(row["high"]),
                "low": float(row["low"]),
                "close": float(row["close"]),
                "vol": int(row["vol"]),
                "amount": float(row["amount"]),
                "datetime": str(row["datetime"]) if row.get("datetime") else "",
            }
            print(json.dumps(record))
    except ConnectionError as e:
        print(f"连接失败: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"获取 K 线失败: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if api:
            api.disconnect()


def fetch_securities(args: argparse.Namespace) -> None:
    """获取指定交易所的证券列表并以 NDJSON 格式输出。"""
    api = None
    try:
        api = connect_tdx()
        market = 1 if args.exchange.upper() == "SH" else 0
        # 获取股票列表: start=0 表示从第一个开始
        data = api.get_security_list(market, 0)

        if not data:
            sys.exit(0)

        for row in data:
            record = {
                "code": str(row.get("code", "")).strip(),
                "name": str(row.get("name", "")).strip(),
                "exchange": args.exchange.upper(),
            }
            print(json.dumps(record, ensure_ascii=False))
    except ConnectionError as e:
        print(f"连接失败: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"获取证券列表失败: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if api:
            api.disconnect()


def main() -> None:
    parser = argparse.ArgumentParser(description="pytdx 数据获取 CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # kline 子命令
    kline_parser = subparsers.add_parser("kline", help="获取 K 线数据")
    kline_parser.add_argument("--code", required=True, help="证券代码，如 600519")
    kline_parser.add_argument("--period", required=True, help="K 线周期: 1m/5m/15m/30m/60m/1h/1d/1w/1M")
    kline_parser.add_argument("--count", type=int, default=800, help="获取的 K 线根数（默认 800）")

    # securities 子命令
    sec_parser = subparsers.add_parser("securities", help="获取证券列表")
    sec_parser.add_argument("--exchange", required=True, choices=["SH", "SZ"], help="交易所: SH 或 SZ")

    args = parser.parse_args()

    if args.command == "kline":
        fetch_kline(args)
    elif args.command == "securities":
        fetch_securities(args)


if __name__ == "__main__":
    main()
```

**验证**：
```bash
# 语法检查
python3 src/data-storage/sync-engine/src/sources/pytdx/fetcher.py --help
# 应输出 help 信息
```

---

### 2.3 创建 pytdx mapper（NDJSON → ARawRow）

**上下文**：解析 Python 子进程的 NDJSON 输出，映射为 `ARawRow[]`。

**操作**：创建 `src/data-storage/sync-engine/src/sources/pytdx/mappers.ts`

```typescript
import type { ARawRow } from '../../source/base'
import { PytdxDataError } from './types'
import type { PytdxKlineRecord } from './types'

/**
 * 解析 Python 子进程 stdout 中的 NDJSON 行，返回解析后的记录数组。
 * 跳过空行，对非 JSON 行抛 {@link PytdxDataError}。
 *
 * @param stdout - 子进程 stdout 字符串
 * @returns 解析后的 K 线记录数组
 * @throws PytdxDataError 当某行无法解析为有效 JSON 时
 */
function parseNdjSON(stdout: string): PytdxKlineRecord[] {
  const records: PytdxKlineRecord[] = []
  const lines = stdout.trim().split('\n')

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      records.push(JSON.parse(trimmed) as PytdxKlineRecord)
    } catch {
      throw new PytdxDataError(
        `无法解析 NDJSON 行: ${trimmed.slice(0, 500)}`
      )
    }
  }

  return records
}

/**
 * 按时间段换算粒度返回正确的 K 线根数。
 * 基础数 800 用于日线（约 3 年），分钟线按 60 倍放大。
 *
 * @param period - pytdx 周期标识（'1d' / '60m' / '1h' 等）
 * @returns 应请求的 count 值
 */
function getCountForPeriod(period: string): number {
  if (period.includes('m')) return 48000   // 分钟线 ~1 个月
  if (period === '60m' || period === '1h') return 4000  // 小时线 ~半年
  return 800  // 日线及以上
}

/**
 * 将时间戳区间转换为 pytdx 日期参数。
 * 启用 `--from` / `--to` 参数时使用，当前基础实现通过 count 控制。
 */
function toDateStr(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10)
}

/**
 * 将 pytdx K 线记录数组映射为 {@link ARawRow} 数组。
 *
 * @param records - pytdx 原始 K 线记录
 * @param interval - 原始请求的 K 线周期（用于映射 count）
 * @returns ARawRow 数组
 */
export function pytdxKlinesToRows(
  records: PytdxKlineRecord[],
  interval: string,
): ARawRow[] {
  return records.map(r => ({
    timestampStart: r.datetime
      ? new Date(r.datetime.replace(' ', 'T') + (r.datetime.includes('T') ? '' : 'T00:00:00')).getTime()
      : 0,
    dateClosed: (r.datetime || '').slice(0, 10),
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.vol,
    amount: r.amount,
    adjustFlag: 'none',
    changeRatio: null,
    turnoverRate: null,
    tradeDays: null,
    dataSource: 'PYTDX',
  }))
}

export { parseNdjSON, getCountForPeriod }
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit --project tsconfig.json
```

---

### 2.4 创建 PytdxAdapter

**上下文**：实现 `SyncSource` 接口，通过 `execa` 调用 Python 子进程获取数据。

**操作**：创建 `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts`

```typescript
import { execa } from 'execa'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SyncSource, ARawRow } from '../../source/base'
import {
  PytdxConnectionError,
  PytdxTimeoutError,
  PytdxProcessError,
} from './types'
import { pytdxKlinesToRows, parseNdjSON } from './mappers'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FETCHER_PATH = resolve(__dirname, 'fetcher.py')

/** 默认子进程超时（毫秒） */
const DEFAULT_TIMEOUT_MS = 60_000

/**
 * pytdx（A 股）同步数据源适配器。
 *
 * 实现 {@link SyncSource} 接口，通过 Python 子进程间接调用 pytdx 获取 A 股数据。
 * 通信协议：命令行参数 → Python 进程 → stdout NDJSON → TypeScript parseNdjSON()。
 *
 * @example
 * ```ts
 * const adapter = new PytdxAdapter({ maxRetries: 3 })
 * await adapter.connect({})
 * const symbols = await adapter.fetchSymbols()
 * const rows = await adapter.fetchKlines('600519', '1d', from, to)
 * ```
 */
export class PytdxAdapter implements SyncSource {
  /** 交易所标识 */
  readonly exchange = 'PYTDX'
  /** 数据类型，路由到 A 股 DuckDB 表 */
  readonly kind = 'a-stock' as const

  private maxRetries: number

  /**
   * @param config - 适配器配置
   * @param config.maxRetries - 失败后最大重试次数（默认 3）
   */
  constructor(config: { maxRetries?: number } = {}) {
    this.maxRetries = config.maxRetries ?? 3
  }

  /** 无需额外连接操作 */
  async connect(_config: Record<string, unknown>): Promise<void> {
    // Python 子进程无状态，无需持久连接
  }

  /**
   * 获取上海和深圳交易所的全部 A 股标的列表。
   *
   * @returns 证券代码列表
   */
  async fetchSymbols(): Promise<string[]> {
    const codes: string[] = []

    for (const exchange of ['SH', 'SZ'] as const) {
      const result = await this.execPython(
        ['securities', '--exchange', exchange],
        `获取 ${exchange} 证券列表`,
      )
      const lines = result.stdout.trim().split('\n').filter(l => l.trim())
      for (const line of lines) {
        try {
          const sec = JSON.parse(line) as { code: string }
          if (sec.code) codes.push(sec.code)
        } catch {
          // 跳过解析失败的行
        }
      }
    }

    return codes
  }

  /**
   * 拉取指定标的、周期、时间范围的 K 线数据。
   *
   * @param symbol - 证券代码（如 '600519'）
   * @param interval - K 线周期
   * @param _from - 起始时间戳（Unix ms）— 当前通过 count 控制
   * @param _to - 结束时间戳（Unix ms）— 当前通过 count 控制
   * @returns ARawRow 数组
   */
  async fetchKlines(
    symbol: string,
    interval: string,
    _from: number,
    _to: number,
  ): Promise<ARawRow[]> {
    // 将项目周期格式映射为 pytdx 可识别的周期名
    const period = interval === '1h' ? '60m' : interval
    const count = period === '1d' ? 5000 : 4000   // 日线 ~20 年，小时线 ~半年

    const result = await this.execPython(
      ['kline', '--code', symbol, '--period', period, '--count', String(count)],
      `获取 ${symbol} ${period} K线`,
    )

    const records = parseNdjSON(result.stdout.trim())
    return pytdxKlinesToRows(records, interval)
  }

  /**
   * 执行 Python 子进程，支持重试。
   *
   * @param args - 命令行参数（不含脚本路径）
   * @param label - 用于错误消息的任务描述
   * @returns execa 执行结果
   * @throws PytdxConnectionError / PytdxTimeoutError / PytdxProcessError
   */
  private async execPython(
    args: string[],
    label: string,
  ): Promise<{ stdout: string; stderr: string }> {
    let lastError: Error | undefined

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await execa('python3', [FETCHER_PATH, ...args], {
          timeout: DEFAULT_TIMEOUT_MS,
          reject: false,   // 自己处理 exit code
        })

        if (result.exitCode !== 0) {
          const msg = result.stderr || result.stdout || '未知错误'
          // 判断是否为连接类错误
          if (msg.includes('连接失败') || msg.includes('Connection')) {
            throw new PytdxConnectionError(`pytdx ${label}: ${msg.trim()}`)
          }
          throw new PytdxProcessError(
            `pytdx ${label} (exit ${result.exitCode}): ${msg.trim()}`,
            result.exitCode,
            result.stderr,
          )
        }

        return { stdout: result.stdout, stderr: result.stderr }
      } catch (err) {
        lastError = err as Error
        // 连接错误和超时错误 → 可重试
        if (err instanceof PytdxConnectionError || err instanceof PytdxTimeoutError) {
          if (attempt < this.maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 30000)
            await new Promise(r => setTimeout(r, delay))
            continue
          }
        }
        // 被 execa kill (超时) → 包装为 PytdxTimeoutError
        if ((err as any).isCanceled || (err as any).timedOut) {
          throw new PytdxTimeoutError(`pytdx ${label}: 子进程超时 (${DEFAULT_TIMEOUT_MS}ms)`)
        }
        throw err
      }
    }

    throw lastError!
  }
}
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit --project tsconfig.json
```

---

### 2.5 在 CLI 中注册 PYTDX 源

**上下文**：`cli.ts` 是数据源注册的入口，需要新增 `PYTDX` 注册。

**操作**：修改 `src/data-storage/sync-engine/src/cli.ts`

在文件顶部的 import 区域添加：

```typescript
import { PytdxAdapter } from './sources/pytdx/pytdx-adapter'
```

在 `SyncManager.registerSource` 调用区（OKX 和 TICKFLOW 之后）添加：

```typescript
SyncManager.registerSource('PYTDX', () => new PytdxAdapter({
  maxRetries: 3,
}))
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit --project tsconfig.json
```

---

### 2.6 在配置文件块中新增 PYTDX 段

**上下文**：SYNC 引擎依赖 `sync.config.json` 来驱动各交易所的同步配置。

**操作**：追加 `data/market-data-sync/sync.config.json` 的 `exchanges` 块（**手动追加**，不覆盖已有内容）：

```json
"PYTDX": {
  "enabled": true,
  "intervals": ["1d", "1h"],
  "symbols": "all",
  "symbolFilter": {
    "codePrefixes": ["3", "6", "0"],
    "excludeNamePatterns": ["ST"]
  },
  "backfill": {
    "batchSize": 5,
    "maxConcurrent": 1,
    "countPerBatch": 5000
  },
  "request": {
    "maxRetries": 3,
    "baseDelayMs": 2000,
    "maxDelayMs": 30000
  },
  "autoSync": {
    "enabled": false,
    "marketType": "a-stock",
    "timezone": "Asia/Shanghai",
    "closeHour": 15,
    "closeMinute": 0
  }
}
```

> **说明**：`batchSize: 5` 和 `maxConcurrent: 1` 是保守值，因为 pytdx 每个子进程独占一个通达信 TCP 连接，高并发可能触发主站限流或连接拒绝。后续根据实测数据调整。

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec node dist/cli.js --status
```

---

### 2.7 检查 `execa` 依赖

**上下文**：`PytdxAdapter` 依赖 `execa` 库执行 Python 子进程。

**操作**：确认 `execa` 已在 sync-engine 的 `package.json` 中声明。

```bash
cd src/data-storage/sync-engine && pnpm list execa
```

如果缺失，安装：

```bash
pnpm --filter @hon/trading-agents/market-data-sync add execa
```

**验证**：
```bash
pnpm --filter @hon/trading-agents/market-data-sync exec tsc --noEmit --project tsconfig.json
```

---

## 自检清单

- [ ] **Spec coverage**: 检查所有 spec scenarios 是否都在 tasks 中有对应的实现步骤
- [ ] **Type consistency**: `ARawRow.dataSource` → `AKlineRow.dataSource` → `INSERT INTO kline_a (data_source, ...)` 链路完整
- [ ] **Backward compatibility**: `QueryOptions.dataSource` 为可选字段，不传时行为与变更前一致
- [ ] **No hardcoded strings**: `'TICKFLOW'` / `'PYTDX'` 字符串在 mapper 和 adapter 中已使用 `exchange` 属性引用
- [ ] **Placeholder scan**: 搜索 `// TODO`、`FIXME`、`XXX`，确保无遗留
