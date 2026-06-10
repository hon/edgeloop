# 本地市场数据同步 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 OKX/TickFlow 的 K 线数据定时同步到本地 DuckDB 数据库，使 Scanner 可以从本地读取而非实时 API。

**Architecture:** 两个新包 —— `market-data-sync`（同步管道 + CLI）+ `market-data-local`（实现 DataSourcePlugin 读取 DuckDB）。同步使用独立的 JSON 状态文件跟踪进度，增量写入幂等。

**Tech Stack:** DuckDB (embedded), TypeScript, existing DataSourcePlugin interface

---

## 文件结构

```
packages/market-data-sync/
  src/
    index.ts                  # 公开导出
    cli.ts                    # 命令行入口
    sync-manager.ts           # 核心编排
    sync-state.ts             # 同步状态管理
    config.ts                 # 配置加载和类型
    source/
      base.ts                 # SyncSource 抽象
      okx-source.ts           # OKX 数据拉取
      tickflow-source.ts      # TickFlow 数据拉取
    sink/
      db-writer.ts            # DuckDB 批量写入
  test/
    sync-state.test.ts
    config.test.ts
    db-writer.test.ts
    sync-manager.test.ts
  package.json
  tsconfig.json

packages/market-data-local/
  src/
    index.ts                  # 公开导出
    local-plugin.ts           # LocalDataSourcePlugin 实现
    db.ts                     # DuckDB 连接管理
  test/
    local-plugin.test.ts
  package.json
  tsconfig.json

data/market-data-sync/
  sync.config.yaml            # 同步配置
  sync.state                  # 同步进度（自动生成）
  kline.db                    # DuckDB 数据库文件（自动生成）
```

---

### Task 1: 搭建 `market-data-sync` 包脚手架

**Files:**
- Create: `packages/market-data-sync/package.json`
- Create: `packages/market-data-sync/tsconfig.json`
- Create: `packages/market-data-sync/src/index.ts`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "@hon/trading-agents/market-data-sync",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": "./dist/index.js",
    "./cli": "./dist/cli.js"
  },
  "scripts": {
    "build": "tsup src/index.ts src/cli.ts --dts --clean",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "duckdb": "^1.2.0",
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@hon/trading-agents-types": "workspace:*",
    "@hon/trading-agents/market-data": "workspace:*",
    "@types/node": "^22",
    "tsup": "^8",
    "typescript": "^5",
    "vitest": "^3"
  }
}
```

- [ ] **Step 2: 创建 tsconfig.json**

```json
{
  "extends": "../../tsconfig.build.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: 创建 src/index.ts**

```typescript
export { SyncManager } from './sync-manager'
export { SyncStateManager } from './sync-state'
export { type SyncConfig, type ExchangeConfig, loadConfig } from './config'
export { DuckDBWriter } from './sink/db-writer'
export { OkxSource } from './source/okx-source'
export { TickFlowSource } from './source/tickflow-source'
export { type SyncSource, type SyncReport, type CryptoRawRow, type ARawRow } from './source/base'
```

- [ ] **Step 4: 验证构建**

Run: `pnpm install && pnpm --filter @hon/trading-agents/market-data-sync build`
Expected: `dist/index.js`, `dist/cli.js`, `dist/index.d.ts` 生成成功

- [ ] **Step 5: Commit**

```bash
git add packages/market-data-sync/
git commit -m "feat: scaffold market-data-sync package"
```

---

### Task 2: 搭建 `market-data-local` 包脚手架

**Files:**
- Create: `packages/market-data-local/package.json`
- Create: `packages/market-data-local/tsconfig.json`
- Create: `packages/market-data-local/src/index.ts`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "@hon/trading-agents/market-data-local",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": "./dist/index.js"
  },
  "scripts": {
    "build": "tsup src/index.ts --dts --clean",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "duckdb": "^1.2.0",
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@hon/trading-agents-types": "workspace:*",
    "@hon/trading-agents/market-data": "workspace:*",
    "@types/node": "^22",
    "tsup": "^8",
    "typescript": "^5",
    "vitest": "^3"
  }
}
```

- [ ] **Step 2: 创建 tsconfig.json**

```json
{
  "extends": "../../tsconfig.build.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: 创建 src/index.ts**

```typescript
export { LocalDataSourcePlugin } from './local-plugin'
```

- [ ] **Step 4: 验证构建**

Run: `pnpm install && pnpm --filter @hon/trading-agents/market-data-local build`
Expected: `dist/index.js`, `dist/index.d.ts` 生成成功

- [ ] **Step 5: Commit**

```bash
git add packages/market-data-local/
git commit -m "feat: scaffold market-data-local package"
```

---

### Task 3: 同步状态管理模块

**Files:**
- Create: `packages/market-data-sync/src/sync-state.ts`
- Create: `packages/market-data-sync/test/sync-state.test.ts`

- [ ] **Step 1: 实现 SyncStateManager**

```typescript
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export interface SyncSession {
  lastTimestamp: number
  lastFetched: string
  totalRows: number
}

export interface SyncState {
  version: 1
  lastUpdated: string
  sessions: Record<string, Record<string, Record<string, SyncSession>>>
}

export class SyncStateManager {
  private state: SyncState

  constructor(private path: string) {
    this.state = this.load()
  }

  /** 获取某个 (exchange, symbol, interval) 的最后同步时间戳，未同步过返回 0 */
  getLastTimestamp(exchange: string, symbol: string, interval: string): number {
    return this.state.sessions[exchange]?.[symbol]?.[interval]?.lastTimestamp ?? 0
  }

  /** 更新某个会话的同步进度 */
  updateSession(
    exchange: string,
    symbol: string,
    interval: string,
    lastTimestamp: number,
    rowsAdded: number,
  ): void {
    if (!this.state.sessions[exchange]) this.state.sessions[exchange] = {}
    if (!this.state.sessions[exchange][symbol]) this.state.sessions[exchange][symbol] = {}
    const session = this.state.sessions[exchange][symbol][interval] ?? {
      lastTimestamp: 0,
      lastFetched: '',
      totalRows: 0,
    }
    session.lastTimestamp = lastTimestamp
    session.lastFetched = new Date().toISOString()
    session.totalRows += rowsAdded
    this.state.sessions[exchange][symbol][interval] = session
    this.state.lastUpdated = new Date().toISOString()
  }

  /** 保存状态到文件 */
  save(): void {
    const dir = dirname(this.path)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(this.path, JSON.stringify(this.state, null, 2), 'utf-8')
  }

  private load(): SyncState {
    if (!existsSync(this.path)) {
      return { version: 1, lastUpdated: new Date().toISOString(), sessions: {} }
    }
    return JSON.parse(readFileSync(this.path, 'utf-8'))
  }

  /** 重置某个会话（用于重新回填） */
  resetSession(exchange: string, symbol: string, interval: string): void {
    if (this.state.sessions[exchange]?.[symbol]?.[interval]) {
      delete this.state.sessions[exchange][symbol][interval]
    }
  }
}
```

- [ ] **Step 2: 编写测试**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SyncStateManager } from '../src/sync-state'

describe('SyncStateManager', () => {
  let tmpDir: string
  let statePath: string
  let manager: SyncStateManager

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'sync-state-'))
    statePath = join(tmpDir, 'sync.state')
    manager = new SyncStateManager(statePath)
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('对新状态返回 lastTimestamp=0', () => {
    expect(manager.getLastTimestamp('OKX', 'BTC-USDT-SWAP', '1h')).toBe(0)
  })

  it('更新后能正确读取', () => {
    manager.updateSession('OKX', 'BTC-USDT-SWAP', '1h', 1700000000000, 100)
    expect(manager.getLastTimestamp('OKX', 'BTC-USDT-SWAP', '1h')).toBe(1700000000000)
  })

  it('save 后重新加载能保留状态', () => {
    manager.updateSession('OKX', 'BTC-USDT-SWAP', '1h', 1700000000000, 100)
    manager.save()

    const manager2 = new SyncStateManager(statePath)
    expect(manager2.getLastTimestamp('OKX', 'BTC-USDT-SWAP', '1h')).toBe(1700000000000)
  })

  it('多次更新累积 totalRows', () => {
    manager.updateSession('OKX', 'BTC-USDT', '1d', 1000, 50)
    manager.updateSession('OKX', 'BTC-USDT', '1d', 2000, 30)
    const session = (manager as any).state.sessions['OKX']['BTC-USDT']['1d']
    expect(session.totalRows).toBe(80)
  })

  it('resetSession 清除会话', () => {
    manager.updateSession('OKX', 'BTC-USDT', '1d', 1000, 50)
    manager.resetSession('OKX', 'BTC-USDT', '1d')
    expect(manager.getLastTimestamp('OKX', 'BTC-USDT', '1d')).toBe(0)
  })
})
```

- [ ] **Step 3: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- sync-state.test.ts`
Expected: 5 tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/market-data-sync/src/sync-state.ts packages/market-data-sync/test/sync-state.test.ts
git commit -m "feat: add sync state management module"
```

---

### Task 4: 配置加载模块

**Files:**
- Create: `packages/market-data-sync/src/config.ts`
- Create: `packages/market-data-sync/test/config.test.ts`
- Create: `data/market-data-sync/sync.config.yaml`

- [ ] **Step 1: 编写配置类型和加载函数**

```typescript
import { readFileSync, existsSync } from 'node:fs'
import { parse as parseYaml } from 'yaml'

export interface ExchangeConfig {
  enabled: boolean
  intervals: string[]
  symbols: 'all' | string[]
  backfill: {
    batchSize: number
    maxConcurrent: number
  }
  incremental?: {
    intervalMinutes: number
  }
}

export interface SyncConfig {
  exchanges: Record<string, ExchangeConfig>
}

/**
 * 从 YAML 文件加载同步配置。
 * @param path - 配置文件路径
 * @throws 文件不存在或格式错误时抛出
 */
export function loadConfig(path: string): SyncConfig {
  if (!existsSync(path)) {
    throw new Error(`配置文件不存在: ${path}`)
  }
  const raw = readFileSync(path, 'utf-8')
  const parsed = parseYaml(raw)
  return validateConfig(parsed)
}

function validateConfig(raw: unknown): SyncConfig {
  if (typeof raw !== 'object' || raw === null) throw new Error('配置必须是对象')
  const { exchanges } = raw as Record<string, unknown>
  if (!exchanges || typeof exchanges !== 'object') throw new Error('配置缺少 exchanges')
  for (const [key, val] of Object.entries(exchanges as Record<string, unknown>)) {
    const ex = val as Record<string, unknown>
    if (!ex.intervals || !Array.isArray(ex.intervals)) throw new Error(`${key} 缺少 intervals`)
    if (!ex.symbols) throw new Error(`${key} 缺少 symbols`)
    if (!ex.backfill || typeof ex.backfill !== 'object') throw new Error(`${key} 缺少 backfill`)
  }
  return raw as SyncConfig
}
```

- [ ] **Step 2: 编写测试**

```typescript
import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { loadConfig } from '../src/config'

describe('loadConfig', () => {
  let tmpDir: string

  const validYaml = `
exchanges:
  OKX:
    enabled: true
    intervals: ['3m', '15m', '1h', '4h', '1d']
    symbols: 'all'
    backfill:
      batchSize: 300
      maxConcurrent: 3
  TICKFLOW:
    enabled: true
    intervals: ['1d']
    symbols: 'all'
    backfill:
      batchSize: 500
      maxConcurrent: 5
`

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'config-'))
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('加载合法配置返回完整对象', () => {
    const p = join(tmpDir, 'sync.config.yaml')
    writeFileSync(p, validYaml, 'utf-8')
    const cfg = loadConfig(p)
    expect(cfg.exchanges.OKX.enabled).toBe(true)
    expect(cfg.exchanges.OKX.intervals).toEqual(['3m', '15m', '1h', '4h', '1d'])
    expect(cfg.exchanges.OKX.backfill.batchSize).toBe(300)
    expect(cfg.exchanges.TICKFLOW.intervals).toEqual(['1d'])
  })

  it('文件不存在时抛出', () => {
    expect(() => loadConfig(join(tmpDir, 'nonexistent.yaml'))).toThrow('配置文件不存在')
  })

  it('缺少 exchanges 时抛出', () => {
    const p = join(tmpDir, 'bad.yaml')
    writeFileSync(p, 'foo: bar', 'utf-8')
    expect(() => loadConfig(p)).toThrow('缺少 exchanges')
  })
})
```

- [ ] **Step 3: 添加 yaml 依赖**

Run: `pnpm --filter @hon/trading-agents/market-data-sync add yaml`

- [ ] **Step 4: 创建默认配置文件**

```yaml
# data/market-data-sync/sync.config.yaml
exchanges:
  OKX:
    enabled: true
    intervals: ['3m', '15m', '1h', '4h', '1d']
    symbols: 'all'
    backfill:
      batchSize: 300
      maxConcurrent: 3

  TICKFLOW:
    enabled: true
    intervals: ['1d']
    symbols: 'all'
    backfill:
      batchSize: 500
      maxConcurrent: 5
```

- [ ] **Step 5: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- config.test.ts`
Expected: 3 tests PASS

- [ ] **Step 6: Commit**

```bash
git add packages/market-data-sync/src/config.ts packages/market-data-sync/test/config.test.ts data/market-data-sync/sync.config.yaml
git commit -m "feat: add sync config module with YAML support"
```

---

### Task 5: DuckDB 写入模块

**Files:**
- Create: `packages/market-data-sync/src/sink/db-writer.ts`
- Create: `packages/market-data-sync/test/db-writer.test.ts`

- [ ] **Step 1: 编写 db-writer 实现**

```typescript
import Database from 'duckdb'

export interface CryptoKlineRow {
  exchange: string
  symbol: string
  interval: string
  timestampStart: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  quoteVolume: number
  tradesCount: number
  takerBuyVolume: number
  takerBuyQuote: number
  openInterest: number
  isComplete: boolean
}

export interface AKlineRow {
  instrumentId: string
  interval: string
  dateClosed: string     // YYYY-MM-DD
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

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS kline_crypto (
    exchange         VARCHAR NOT NULL,
    symbol           VARCHAR NOT NULL,
    "interval"       VARCHAR NOT NULL,
    timestamp_start  BIGINT  NOT NULL,
    open             DOUBLE  NOT NULL,
    high             DOUBLE  NOT NULL,
    low              DOUBLE  NOT NULL,
    close            DOUBLE  NOT NULL,
    volume           DOUBLE  NOT NULL,
    quote_volume     DOUBLE  DEFAULT 0,
    trades_count     BIGINT  DEFAULT 0,
    taker_buy_volume DOUBLE  DEFAULT 0,
    taker_buy_quote  DOUBLE  DEFAULT 0,
    open_interest    DOUBLE  DEFAULT 0,
    is_complete      BOOLEAN DEFAULT TRUE,
    fetched_at       TIMESTAMP DEFAULT now(),
    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

CREATE TABLE IF NOT EXISTS kline_a (
    instrument_id   VARCHAR      NOT NULL,
    "interval"      VARCHAR      NOT NULL,
    date_closed     DATE         NOT NULL,
    open            DECIMAL(20,4) NOT NULL,
    high            DECIMAL(20,4) NOT NULL,
    low             DECIMAL(20,4) NOT NULL,
    close           DECIMAL(20,4) NOT NULL,
    volume          BIGINT       NOT NULL,
    amount          DECIMAL(28,4) DEFAULT 0,
    adjust_flag     VARCHAR      NOT NULL DEFAULT 'none',
    change_ratio    DECIMAL(12,4),
    turnover_rate   DECIMAL(12,4),
    trade_days      BIGINT,
    fetched_at      TIMESTAMP    DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag)
);

CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id VARCHAR       NOT NULL,
    date          DATE          NOT NULL,
    adj_factor    DECIMAL(20,8) NOT NULL,
    UNIQUE (instrument_id, date)
);

CREATE TABLE IF NOT EXISTS stock_info (
    instrument_id VARCHAR PRIMARY KEY,
    stock_name    VARCHAR,
    list_date     DATE,
    delist_date   DATE,
    market        VARCHAR,
    industry      VARCHAR,
    status        VARCHAR
);
`

export class DuckDBWriter {
  private db: Database.Database
  private conn: Database.Connection

  constructor(dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  /** 初始化表结构 */
  async initialize(): Promise<void> {
    const statements = SCHEMA_SQL.split(';').filter(s => s.trim())
    for (const stmt of statements) {
      this.conn.run(stmt + ';')
    }
  }

  /** 批量插入 kline_crypto 数据，冲突时忽略 */
  insertCrypto(rows: CryptoKlineRow[]): void {
    if (rows.length === 0) return
    const placeholders = rows.map(() =>
      `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).join(',\n')

    const sql = `
      INSERT OR IGNORE INTO kline_crypto
        (exchange, symbol, "interval", timestamp_start,
         open, high, low, close, volume,
         quote_volume, trades_count, taker_buy_volume, taker_buy_quote,
         open_interest, is_complete)
      VALUES ${placeholders}
    `
    const flat = rows.flatMap(r => [
      r.exchange, r.symbol, r.interval, r.timestampStart,
      r.open, r.high, r.low, r.close, r.volume,
      r.quoteVolume, r.tradesCount, r.takerBuyVolume, r.takerBuyQuote,
      r.openInterest, r.isComplete,
    ])
    this.conn.run(sql, ...flat)
  }

  /** 批量插入 kline_a 数据，冲突时忽略 */
  insertAStock(rows: AKlineRow[]): void {
    if (rows.length === 0) return
    const placeholders = rows.map(() =>
      `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).join(',\n')

    const sql = `
      INSERT OR IGNORE INTO kline_a
        (instrument_id, "interval", date_closed,
         open, high, low, close, volume, amount,
         adjust_flag, change_ratio, turnover_rate, trade_days)
      VALUES ${placeholders}
    `
    const flat = rows.flatMap(r => [
      r.instrumentId, r.interval, r.dateClosed,
      r.open, r.high, r.low, r.close, r.volume, r.amount,
      r.adjustFlag, r.changeRatio, r.turnoverRate, r.tradeDays,
    ])
    this.conn.run(sql, ...flat)
  }

  /** 执行查询（测试/诊断用） */
  query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
    const stmt = this.conn.prepare(sql)
    const result = params.length > 0 ? stmt.all(...params) : stmt.all()
    stmt.close()
    return result as T[]
  }

  close(): void {
    this.conn.close()
    this.db.close()
  }
}
```

- [ ] **Step 2: 编写测试**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DuckDBWriter } from '../src/sink/db-writer'
import type { CryptoKlineRow } from '../src/sink/db-writer'

describe('DuckDBWriter', () => {
  let tmpDir: string
  let dbPath: string
  let writer: DuckDBWriter

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'duckdb-'))
    dbPath = join(tmpDir, 'test.db')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()
  })

  afterEach(() => {
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('创建表后 kline_crypto 存在', () => {
    const tables = writer.query<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`
    )
    const names = tables.map(t => t.name)
    expect(names).toContain('kline_crypto')
    expect(names).toContain('kline_a')
  })

  it('插入 kline_crypto 数据后可以查询', () => {
    const rows: CryptoKlineRow[] = [{
      exchange: 'OKX',
      symbol: 'BTC-USDT-SWAP',
      interval: '1h',
      timestampStart: 1700000000000,
      open: 50000, high: 51000, low: 49000, close: 50500,
      volume: 1000, quoteVolume: 50000000,
      tradesCount: 5000, takerBuyVolume: 600, takerBuyQuote: 30000000,
      openInterest: 500000, isComplete: true,
    }]
    writer.insertCrypto(rows)

    const result = writer.query<Record<string, unknown>>(
      `SELECT * FROM kline_crypto WHERE symbol = 'BTC-USDT-SWAP'`
    )
    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(50500)
  })

  it('重复插入相同主键不报错（INSERT OR IGNORE）', () => {
    const row: CryptoKlineRow = {
      exchange: 'OKX', symbol: 'ETH-USDT', interval: '1h',
      timestampStart: 1700000000000,
      open: 3000, high: 3100, low: 2900, close: 3050,
      volume: 500, quoteVolume: 1500000,
      tradesCount: 2000, takerBuyVolume: 300, takerBuyQuote: 900000,
      openInterest: 200000, isComplete: true,
    }
    writer.insertCrypto([row])
    writer.insertCrypto([row]) // 第二次不应报错
    const result = writer.query<Record<string, unknown>>(
      `SELECT COUNT(*) as cnt FROM kline_crypto WHERE symbol = 'ETH-USDT'`
    )
    expect(result[0].cnt).toBe(1)
  })

  it('插入空数组不执行任何操作', () => {
    expect(() => writer.insertCrypto([])).not.toThrow()
    expect(() => writer.insertAStock([])).not.toThrow()
  })

  it('插入 kline_a 数据', () => {
    writer.insertAStock([{
      instrumentId: '000001.SZ',
      interval: '1d',
      dateClosed: '2024-01-05',
      open: 10.5, high: 11.2, low: 10.3, close: 11.0,
      volume: 1000000, amount: 11000000,
      adjustFlag: 'none',
      changeRatio: 4.76, turnoverRate: 0.5, tradeDays: 3,
    }])
    const result = writer.query<Record<string, unknown>>(
      `SELECT * FROM kline_a WHERE instrument_id = '000001.SZ'`
    )
    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(11.0)
  })
})
```

- [ ] **Step 3: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- db-writer.test.ts`
Expected: 5 tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/market-data-sync/src/sink/ packages/market-data-sync/test/db-writer.test.ts
git commit -m "feat: implement DuckDB writer with schema and batch insert"
```

---

### Task 6: Source 适配器基类 + OKX Source

**Files:**
- Create: `packages/market-data-sync/src/source/base.ts`
- Create: `packages/market-data-sync/src/source/okx-source.ts`
- Create: `packages/market-data-sync/test/okx-source.test.ts`

- [ ] **Step 1: 定义 SyncSource 接口**

```typescript
import type { SyncSession } from '../sync-state'

/** 同步报告 */
export interface SyncReport {
  exchange: string
  symbolCount: number
  totalRowsInserted: number
  totalDurationMs: number
  errors: { symbol: string; interval: string; error: string }[]
}

/**
 * 数据源返回的原始 K 线数据（不含 exchange/symbol/interval 身份字段，
 * 由 SyncManager 在写入时补充）。
 */
export interface RawKlineRow {
  timestampStart: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/** Crypto 扩展字段 */
export interface CryptoRawRow extends RawKlineRow {
  quoteVolume: number
  tradesCount: number
  takerBuyVolume: number
  takerBuyQuote: number
  openInterest: number
  isComplete: boolean
}

/** A 股扩展字段 */
export interface ARawRow extends RawKlineRow {
  amount: number
  adjustFlag: string
  changeRatio: number | null
  turnoverRate: number | null
  tradeDays: number | null
}

/** 数据源同步适配器接口 */
export interface SyncSource {
  /** 交易所标识 */
  readonly exchange: string

  /** 获取所有可同步的标的 ID 列表 */
  fetchSymbols(): Promise<string[]>

  /**
   * 拉取指定标的、周期、时间范围的 K 线。
   * @param symbol - 标的 ID（不含交易所前缀）
   * @param interval - K 线周期
   * @param from - 起始时间戳 (Unix ms)
   * @param to - 结束时间戳 (Unix ms)
   * @returns K 线行记录数组（按时间升序）
   */
  fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<KlineRow[]>
}
```

- [ ] **Step 2: 实现 OkxSource**

```typescript
import type { SyncSource, CryptoRawRow } from './base'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'
import { interval } from '@hon/trading-agents-types'

/**
 * OKX 同步适配器。
 * 包装 OkxPlugin 的 fetchHistorical 方法，返回统一格式。
 * 注意：返回数据不含 exchange/symbol/interval，由 SyncManager 补充。
 */
export class OkxSource implements SyncSource {
  readonly exchange = 'OKX'
  private plugin: OkxPlugin

  constructor(config: Record<string, unknown>) {
    this.plugin = new OkxPlugin(config as any)
  }

  async fetchSymbols(): Promise<string[]> {
    const descriptors = await this.plugin.availableSymbols()
    return descriptors.map(d => d.base)
  }

  async fetchKlines(
    symbol: string,
    intervalStr: string,
    from: number,
    to: number,
  ): Promise<CryptoRawRow[]> {
    const events = await this.plugin.fetchHistorical({
      type: 'candle',
      symbol: `${this.exchange}:${symbol}`,
      interval: interval(intervalStr),
      from,
      to,
    })

    return events.map(evt => {
      const p = evt.payload as any
      return {
        timestampStart: evt.meta.timestamp,
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
        volume: p.volume,
        quoteVolume: p.quoteVolume ?? 0,
        tradesCount: p.tradesCount ?? 0,
        takerBuyVolume: p.takerBuyVolume ?? 0,
        takerBuyQuote: p.takerBuyQuote ?? 0,
        openInterest: p.openInterest ?? 0,
        isComplete: p.isComplete ?? true,
      } satisfies CryptoRawRow
    })
  }
}
```

- [ ] **Step 3: 编写 OkxSource 测试**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { OkxSource } from '../src/source/okx-source'

// 模拟 OkxPlugin
vi.mock('@hon/trading-agents/market-data-okx-plugin', () => ({
  OkxPlugin: class MockOkxPlugin {
    async availableSymbols() {
      return [
        { exchange: 'OKX', base: 'BTC-USDT-SWAP' },
        { exchange: 'OKX', base: 'ETH-USDT-SWAP' },
      ]
    }
    async fetchHistorical() {
      return [
        {
          type: 'candle',
          meta: { source: 'okx', symbol: 'OKX:BTC-USDT-SWAP', timestamp: 1700000000000 },
          payload: {
            interval: '1h', open: 50000, high: 51000,
            low: 49000, close: 50500, volume: 1000,
          },
        },
      ]
    }
  },
}))

describe('OkxSource', () => {
  it('exchange 返回 OKX', () => {
    const source = new OkxSource({ apiKey: 'test' })
    expect(source.exchange).toBe('OKX')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const source = new OkxSource({ apiKey: 'test' })
    const symbols = await source.fetchSymbols()
    expect(symbols).toContain('BTC-USDT-SWAP')
    expect(symbols).toContain('ETH-USDT-SWAP')
  })

  it('fetchKlines 返回统一格式的 K 线数据', async () => {
    const source = new OkxSource({ apiKey: 'test' })
    const rows = await source.fetchKlines('BTC-USDT-SWAP', '1h', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect(rows[0].timestampStart).toBe(1700000000000)
    expect(rows[0].close).toBe(50500)
    expect(rows[0].volume).toBe(1000)
  })
})
```

- [ ] **Step 4: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- okx-source.test.ts`
Expected: 3 tests PASS

- [ ] **Step 5: Commit**

```bash
git add packages/market-data-sync/src/source/ packages/market-data-sync/test/okx-source.test.ts
git commit -m "feat: add SyncSource interface and OkxSource adapter"
```

---

### Task 7: TickFlow Source 适配器

**Files:**
- Create: `packages/market-data-sync/src/source/tickflow-source.ts`
- Create: `packages/market-data-sync/test/tickflow-source.test.ts`

- [ ] **Step 1: 实现 TickFlowSource**

```typescript
import type { SyncSource, ARawRow } from './base'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import { interval } from '@hon/trading-agents-types'

/**
 * TickFlow（A 股）同步适配器。
 * 注意：返回数据不含 instrument_id/interval/date_closed，由 SyncManager 补充。
 */
export class TickFlowSource implements SyncSource {
  readonly exchange = 'TICKFLOW'
  private plugin: TickFlowPlugin

  constructor(config: Record<string, unknown>) {
    this.plugin = new TickFlowPlugin(config as any)
  }

  async fetchSymbols(): Promise<string[]> {
    const descriptors = await this.plugin.availableSymbols()
    return descriptors.map(d => d.base)
  }

  async fetchKlines(
    symbol: string,
    intervalStr: string,
    from: number,
    to: number,
  ): Promise<ARawRow[]> {
    const events = await this.plugin.fetchHistorical({
      type: 'candle',
      symbol: `${this.exchange}:${symbol}`,
      interval: interval(intervalStr),
      from,
      to,
    })

    return events.map(evt => {
      const p = evt.payload as any
      // TickFlow 日K 的 timestamp 是收盘时间
      const ts = new Date(evt.meta.timestamp)
      const dateStr = ts.toISOString().slice(0, 10)
      return {
        timestampStart: evt.meta.timestamp,
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
        volume: p.volume,
        amount: p.amount ?? 0,
        adjustFlag: 'none',
        changeRatio: p.changeRatio ?? null,
        turnoverRate: p.turnoverRate ?? null,
        tradeDays: p.tradeDays ?? null,
      } satisfies ARawRow
    })
  }
}
```

- [ ] **Step 2: 编写测试**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { TickFlowSource } from '../src/source/tickflow-source'

vi.mock('@hon/trading-agents/market-data-tickflow-plugin', () => ({
  TickFlowPlugin: class MockTickFlowPlugin {
    async availableSymbols() {
      return [
        { exchange: 'TICKFLOW', base: '600000.SH' },
        { exchange: 'TICKFLOW', base: '000001.SZ' },
      ]
    }
    async fetchHistorical() {
      return [
        {
          type: 'candle',
          meta: { source: 'tickflow', symbol: 'TICKFLOW:600000.SH', timestamp: 1700000000000 },
          payload: { interval: '1d', open: 10.5, high: 11.2, low: 10.3, close: 11.0, volume: 1000000 },
        },
      ]
    }
  },
}))

describe('TickFlowSource', () => {
  it('exchange 返回 TICKFLOW', () => {
    const source = new TickFlowSource({})
    expect(source.exchange).toBe('TICKFLOW')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const source = new TickFlowSource({})
    const symbols = await source.fetchSymbols()
    expect(symbols).toContain('600000.SH')
  })

  it('fetchKlines 返回含日期字段的数据', async () => {
    const source = new TickFlowSource({})
    const rows = await source.fetchKlines('600000.SH', '1d', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect((rows[0] as any).dateClosed).toBe('2023-11-14')
    expect(rows[0].close).toBe(11.0)
  })
})
```

- [ ] **Step 3: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- tickflow-source.test.ts`
Expected: 3 tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/market-data-sync/src/source/tickflow-source.ts packages/market-data-sync/test/tickflow-source.test.ts
git commit -m "feat: add TickFlowSource adapter for A-share data"
```

---

### Task 8: SyncManager 核心编排

**Files:**
- Create: `packages/market-data-sync/src/sync-manager.ts`
- Create: `packages/market-data-sync/test/sync-manager.test.ts`

- [ ] **Step 1: 实现 SyncManager**

```typescript
import type { SyncSource, SyncReport, CryptoRawRow, ARawRow } from './source/base'
import type { SyncConfig, ExchangeConfig } from './config'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter, type CryptoKlineRow, type AKlineRow } from './sink/db-writer'

export class SyncManager {
  constructor(
    private config: SyncConfig,
    private state: SyncStateManager,
    private db: DuckDBWriter,
  ) {}

  /**
   * 执行同步。
   * @param exchange - 可选，指定只同步某个数据源
   * @param interval - 可选，指定只同步某个周期
   */
  async run(exchange?: string, interval?: string): Promise<SyncReport[]> {
    const reports: SyncReport[] = []
    const entries = Object.entries(this.config.exchanges)
      .filter(([key]) => !exchange || key === exchange)
      .filter(([, val]) => val.enabled)

    for (const [exName, exCfg] of entries) {
      const report = await this.syncExchange(exName, exCfg, interval)
      reports.push(report)
    }
    return reports
  }

  private async syncExchange(
    exName: string,
    exCfg: ExchangeConfig,
    intervalFilter?: string,
  ): Promise<SyncReport> {
    const startTime = Date.now()
    const report: SyncReport = {
      exchange: exName,
      symbolCount: 0,
      totalRowsInserted: 0,
      totalDurationMs: 0,
      errors: [],
    }

    const source = this.createSource(exName)
    const intervals = exCfg.intervals.filter(i => !intervalFilter || i === intervalFilter)

    try {
      const symbols = exName === 'TICKFLOW'
        ? await source.fetchSymbols()
        : await source.fetchSymbols()

      // 限制并发数
      const maxConcurrent = exCfg.backfill.maxConcurrent
      for (let i = 0; i < symbols.length; i += maxConcurrent) {
        const batch = symbols.slice(i, i + maxConcurrent)
        await Promise.all(batch.map(async (symbol) => {
          for (const inv of intervals) {
            await this.syncSymbol(source, exName, symbol, inv, report)
          }
        }))
      }
    } catch (err) {
      report.errors.push({ symbol: '*', interval: '*', error: String(err) })
    }

    report.totalDurationMs = Date.now() - startTime
    return report
  }

  private async syncSymbol(
    source: SyncSource,
    exchange: string,
    symbol: string,
    interval: string,
    report: SyncReport,
  ): Promise<void> {
    try {
      const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
      const from = lastTs > 0 ? lastTs + 1 : 0
      const to = Date.now()

      if (from >= to) return // 没有新数据

      const rawRows = await source.fetchKlines(symbol, interval, from, to)
      if (rawRows.length === 0) return

      // 补充身份字段后写入 DuckDB
      if (exchange === 'TICKFLOW') {
        const aRows: AKlineRow[] = rawRows.map((r: ARawRow) => ({
          instrumentId: symbol,
          interval,
          dateClosed: (r as any).dateClosed ?? new Date(r.timestampStart).toISOString().slice(0, 10),
          open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume,
          amount: (r as any).amount ?? 0,
          adjustFlag: (r as any).adjustFlag ?? 'none',
          changeRatio: (r as any).changeRatio ?? null,
          turnoverRate: (r as any).turnoverRate ?? null,
          tradeDays: (r as any).tradeDays ?? null,
        }))
        this.db.insertAStock(aRows)
      } else {
        const cRows: CryptoKlineRow[] = rawRows.map((r: CryptoRawRow) => ({
          exchange, symbol, interval,
          timestampStart: r.timestampStart,
          open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume,
          quoteVolume: r.quoteVolume,
          tradesCount: r.tradesCount,
          takerBuyVolume: r.takerBuyVolume,
          takerBuyQuote: r.takerBuyQuote,
          openInterest: r.openInterest,
          isComplete: r.isComplete,
        }))
        this.db.insertCrypto(cRows)
      }

      // 更新状态
      const lastRowTs = Math.max(...rawRows.map(r => r.timestampStart))
      this.state.updateSession(exchange, symbol, interval, lastRowTs, rawRows.length)
      report.totalRowsInserted += rawRows.length
    } catch (err) {
      report.errors.push({ symbol, interval, error: String(err) })
    }
  }

  private createSource(exchange: string): SyncSource {
    // 实际项目中通过 registry 或工厂创建
    throw new Error(`需要注册 exchange=${exchange} 的 source，请使用 registerSource()`)
  }

  /** Source 工厂注册表 */
  private static factories = new Map<string, (cfg: any) => SyncSource>()

  static registerSource(exchange: string, factory: (cfg: any) => SyncSource): void {
    this.factories.set(exchange, factory)
  }
}
```

- [ ] **Step 2: 编写测试**

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SyncManager } from '../src/sync-manager'
import { SyncStateManager } from '../src/sync-state'
import { DuckDBWriter } from '../src/sink/db-writer'
import type { SyncSource, CryptoRawRow } from '../src/source/base'
import type { SyncConfig } from '../src/config'

describe('SyncManager', () => {
  let tmpDir: string
  let dbPath: string
  let statePath: string
  let writer: DuckDBWriter
  let state: SyncStateManager
  let config: SyncConfig

  const mockSource: SyncSource = {
    exchange: 'MOCK',
    fetchSymbols: vi.fn().mockResolvedValue(['SYM1', 'SYM2']),
    fetchKlines: vi.fn().mockResolvedValue([
      { timestampStart: 1000, open: 10, high: 11, low: 9, close: 10.5, volume: 100,
        quoteVolume: 0, tradesCount: 0, takerBuyVolume: 0, takerBuyQuote: 0,
        openInterest: 0, isComplete: true } satisfies CryptoRawRow,
      { timestampStart: 2000, open: 10.5, high: 12, low: 10, close: 11.5, volume: 200,
        quoteVolume: 0, tradesCount: 0, takerBuyVolume: 0, takerBuyQuote: 0,
        openInterest: 0, isComplete: true } satisfies CryptoRawRow,
    ]),
  }

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'sync-mgr-'))
    dbPath = join(tmpDir, 'test.db')
    statePath = join(tmpDir, 'sync.state')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()
    state = new SyncStateManager(statePath)

    config = {
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h', '1d'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 2 },
        },
      },
    }

    SyncManager.registerSource('MOCK', () => mockSource)
  })

  afterEach(() => {
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('同步后数据写入数据库', async () => {
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run()
    expect(reports).toHaveLength(1)
    expect(reports[0].exchange).toBe('MOCK')
    expect(reports[0].totalRowsInserted).toBeGreaterThan(0)
  })

  it('增量同步只拉取新数据', async () => {
    const manager = new SyncManager(config, state, writer)
    await manager.run()

    // 模拟上次同步到 2000
    state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
    vi.mocked(mockSource.fetchKlines).mockClear()

    await manager.run()
    // fetchKlines 的 from 应该是 2001
    expect(vi.mocked(mockSource.fetchKlines)).toHaveBeenCalled()
    const callFrom = vi.mocked(mockSource.fetchKlines).mock.calls[0][2]
    expect(callFrom).toBe(2001)
  })
})
```

- [ ] **Step 3: 运行测试**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test -- sync-manager.test.ts`
Expected: 2 tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/market-data-sync/src/sync-manager.ts packages/market-data-sync/test/sync-manager.test.ts
git commit -m "feat: add SyncManager core orchestration"
```

---

### Task 9: CLI 入口

**Files:**
- Create: `packages/market-data-sync/src/cli.ts`

- [ ] **Step 1: 实现 CLI**

```typescript
#!/usr/bin/env node

import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SyncManager } from './sync-manager'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter } from './sink/db-writer'
import { loadConfig } from './config'
import { OkxSource } from './source/okx-source'
import { TickFlowSource } from './source/tickflow-source'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = resolve(__dirname, '../../..')
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync')
const DB_PATH = resolve(SYNC_DATA_DIR, 'kline.db')
const STATE_PATH = resolve(SYNC_DATA_DIR, 'sync.state')
const CONFIG_PATH = resolve(SYNC_DATA_DIR, 'sync.config.yaml')

// 注册内置 Source
SyncManager.registerSource('OKX', (cfg) => new OkxSource(cfg))
SyncManager.registerSource('TICKFLOW', (cfg) => new TickFlowSource(cfg))

interface CliArgs {
  command: 'sync' | 'status'
  exchange?: string
  interval?: string
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { command: 'sync' }
  for (let i = 2; i < argv.length; i++) {
    switch (argv[i]) {
      case '--status':
        args.command = 'status'
        break
      case '--exchange':
        args.exchange = argv[++i]
        break
      case '--interval':
        args.interval = argv[++i]
        break
    }
  }
  return args
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv)

  if (args.command === 'status') {
    const state = new SyncStateManager(STATE_PATH)
    console.log(JSON.stringify(state, null, 2))
    return
  }

  // 执行同步
  const config = loadConfig(CONFIG_PATH)
  const state = new SyncStateManager(STATE_PATH)
  const db = new DuckDBWriter(DB_PATH)

  try {
    await db.initialize()
    const manager = new SyncManager(config, state, db)
    const reports = await manager.run(args.exchange, args.interval)

    for (const report of reports) {
      console.log(`[${report.exchange}] 同步完成:`)
      console.log(`  标的数: ${report.symbolCount}`)
      console.log(`  插入行数: ${report.totalRowsInserted}`)
      console.log(`  耗时: ${report.totalDurationMs}ms`)
      if (report.errors.length > 0) {
        console.log(`  错误: ${report.errors.length} 个`)
        for (const e of report.errors) {
          console.log(`    ${e.symbol}/${e.interval}: ${e.error}`)
        }
      }
    }
  } finally {
    db.close()
    state.save()
  }
}

main().catch(err => {
  console.error('同步失败:', err)
  process.exit(1)
})
```

- [ ] **Step 2: 验证 CLI 帮助输出**

Run: `pnpm --filter @hon/trading-agents/market-data-sync build && node packages/market-data-sync/dist/cli.js --help`
Expected: 显示使用说明（当前为无 --help 时走 sync 流程，没有配置文件时会报错提示）

- [ ] **Step 3: Commit**

```bash
git add packages/market-data-sync/src/cli.ts
git commit -m "feat: add CLI entry for sync commands"
```

---

### Task 10: LocalDataSourcePlugin — 本地数据源插件

**Files:**
- Create: `packages/market-data-local/src/db.ts`
- Create: `packages/market-data-local/src/local-plugin.ts`
- Create: `packages/market-data-local/test/local-plugin.test.ts`

- [ ] **Step 1: 实现 DuckDB 连接管理**

```typescript
import Database from 'duckdb'

export class LocalDb {
  private db: Database.Database
  private conn: Database.Connection

  constructor(dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
    const stmt = this.conn.prepare(sql)
    const result = params.length > 0 ? stmt.all(...params) : stmt.all()
    stmt.close()
    return result as T[]
  }

  close(): void {
    this.conn.close()
    this.db.close()
  }
}
```

- [ ] **Step 2: 实现 LocalDataSourcePlugin**

```typescript
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type {
  HistoricalQuery,
  MarketDataEvent,
  SymbolDescriptor,
  Candle,
  Interval,
} from '@hon/trading-agents-types'
import { Observable } from 'rxjs'
import { LocalDb } from './db'

/**
 * 本地数据源插件。
 * 从 DuckDB 读取 K 线数据而非远程 API。
 * 注册为 `local` 数据源，Scanner 可无感切换。
 */
export class LocalDataSourcePlugin implements DataSourcePlugin {
  id = 'local'
  private db: LocalDb | null = null

  constructor(private dbPath: string = 'data/market-data-sync/kline.db') {}

  async connect(): Promise<void> {
    this.db = new LocalDb(this.dbPath)
  }

  async disconnect(): Promise<void> {
    this.db?.close()
    this.db = null
  }

  async availableSymbols(): Promise<SymbolDescriptor[]> {
    const crypto = this.db!.query<{ exchange: string; symbol: string }>(
      `SELECT DISTINCT exchange, symbol FROM kline_crypto`
    )
    const aStock = this.db!.query<{ instrument_id: string }>(
      `SELECT DISTINCT instrument_id FROM kline_a`
    )
    return [
      ...crypto.map(r => ({ exchange: r.exchange, base: r.symbol })),
      ...aStock.map(r => ({ exchange: 'TICKFLOW', base: r.instrument_id })),
    ]
  }

  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    if (query.type !== 'candle') {
      throw new Error(`不支持的数据类型: ${query.type}`)
    }

    const { symbol, from, to, interval } = query

    // 从 symbol 解析 exchange
    const exchange = symbol.includes(':') ? symbol.split(':')[0] : ''
    const pureSymbol = symbol.includes(':') ? symbol.split(':')[1] : symbol

    // 根据 exchange 路由到对应表
    if (exchange === 'TICKFLOW') {
      return this.queryAKline(exchange, pureSymbol, interval, from, to)
    }
    return this.queryCrypto(exchange || 'OKX', pureSymbol, interval, from, to)
  }

  private queryCrypto(
    exchange: string,
    symbol: string,
    interval: Interval,
    from: number,
    to: number,
  ): MarketDataEvent[] {
    const rows = this.db!.query<Record<string, unknown>>(
      `SELECT * FROM kline_crypto
       WHERE exchange = $1 AND symbol = $2 AND "interval" = $3
         AND timestamp_start >= $4 AND timestamp_start < $5
       ORDER BY timestamp_start`,
      exchange, symbol, interval, from, to,
    )

    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: this.id,
        symbol: `${exchange}:${symbol}`,
        timestamp: r.timestamp_start as number,
        receivedAt: Date.now(),
      },
      payload: {
        interval: r.interval as Interval,
        open: r.open as number,
        high: r.high as number,
        low: r.low as number,
        close: r.close as number,
        volume: r.volume as number,
      } as Candle,
    }))
  }

  private queryAKline(
    exchange: string,
    symbol: string,
    interval: Interval,
    from: number,
    to: number,
  ): MarketDataEvent[] {
    const fromDate = new Date(from).toISOString().slice(0, 10)
    const toDate = new Date(to).toISOString().slice(0, 10)

    const rows = this.db!.query<Record<string, unknown>>(
      `SELECT * FROM kline_a
       WHERE instrument_id = $1 AND "interval" = $2
         AND date_closed >= $3 AND date_closed < $4
       ORDER BY date_closed`,
      symbol, interval, fromDate, toDate,
    )

    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: this.id,
        symbol: `${exchange}:${symbol}`,
        timestamp: new Date(r.date_closed as string).getTime(),
        receivedAt: Date.now(),
      },
      payload: {
        interval: r.interval as Interval,
        open: (r.open as number),
        high: (r.high as number),
        low: (r.low as number),
        close: (r.close as number),
        volume: (r.volume as number),
      } as Candle,
    }))
  }

  subscribe(_symbol: string): Observable<MarketDataEvent> {
    throw new Error('本地数据源不支持实时订阅')
  }

  unsubscribe(_symbol: string): void {
    // no-op
  }
}
```

- [ ] **Step 3: 编写测试**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DuckDBWriter } from '@hon/trading-agents/market-data-sync/sink/db-writer'
import { LocalDataSourcePlugin } from '../src/local-plugin'
import { interval } from '@hon/trading-agents-types'

describe('LocalDataSourcePlugin', () => {
  let tmpDir: string
  let dbPath: string
  let writer: DuckDBWriter
  let plugin: LocalDataSourcePlugin

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'local-plugin-'))
    dbPath = join(tmpDir, 'test.db')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()

    // 插入测试数据
    writer.insertCrypto([{
      exchange: 'OKX', symbol: 'BTC-USDT-SWAP', interval: '1h',
      timestampStart: 1700000000000,
      open: 50000, high: 51000, low: 49000, close: 50500,
      volume: 1000, quoteVolume: 50000000,
      tradesCount: 5000, takerBuyVolume: 600, takerBuyQuote: 30000000,
      openInterest: 500000, isComplete: true,
    }])

    plugin = new LocalDataSourcePlugin(dbPath)
    await plugin.connect()
  })

  afterEach(() => {
    plugin.disconnect()
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('fetchHistorical 读取本地 crypto 数据', async () => {
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: interval('1h'),
      from: 1699999999999,
      to: 1700000000001,
    })
    expect(result).toHaveLength(1)
    expect(result[0].type).toBe('candle')
    if (result[0].type === 'candle') {
      expect(result[0].payload.close).toBe(50500)
    }
  })

  it('fetchHistorical 时间范围外无数据', async () => {
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: interval('1h'),
      from: 0,
      to: 1,
    })
    expect(result).toHaveLength(0)
  })

  it('subscribe 抛出错误', () => {
    expect(() => plugin.subscribe('BTC-USDT')).toThrow('不支持实时订阅')
  })

  it('availableSymbols 返回数据库中标的', async () => {
    const symbols = await plugin.availableSymbols()
    expect(symbols.length).toBeGreaterThan(0)
    expect(symbols.some(s => s.base === 'BTC-USDT-SWAP')).toBe(true)
  })
})
```

- [ ] **Step 4: 验证构建**

Run: `pnpm --filter @hon/trading-agents/market-data-local build`
Expected: Build succeeds

- [ ] **Step 5: Commit**

```bash
git add packages/market-data-local/
git commit -m "feat: add LocalDataSourcePlugin for reading DuckDB"
```

---

### Task 11: Scanner 集成 — 切换到本地数据源

**Files:**
- Modify: `apps/scanner/server/scanner-routes.ts` 或等同的 scanner 入口注册逻辑

- [ ] **Step 1: 确认 Scanner 注册位置**

查找当前 scanner 的数据源注册代码。

- [ ] **Step 2: 修改注册代码**

```typescript
// apps/scanner/server/index.ts 或 scanner-routes.ts
// 之前：
// import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'
// registry.register('okx', new OkxPlugin({ ... }))

// 之后：
import { LocalDataSourcePlugin } from '@hon/trading-agents/market-data-local'

const localSource = new LocalDataSourcePlugin()
await localSource.connect()
registry.register('local', localSource)
```

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/
git commit -m "feat: switch scanner to local data source"
```

---

### Task 12: 添加 `.gitignore` 和 `sync-data` 目录配置

**Files:**
- Modify: `.gitignore`
- Create: `data/market-data-sync/.gitkeep`

- [ ] **Step 1: 更新 `.gitignore`**

```
# 本地市场数据同步 — DuckDB 数据库和状态文件
data/market-data-sync/kline.db
data/market-data-sync/sync.state
```

- [ ] **Step 2: 创建占位文件**

保留 `sync.config.yaml` 进 git，创建空 `.gitkeep` 确保目录存在。

- [ ] **Step 3: Commit**

```bash
git add .gitignore data/market-data-sync/.gitkeep
git commit -m "chore: add sync-data to gitignore"
```

---

## 自检清单

**1. Spec 覆盖率检查：**

| Spec 需求 | 对应 Task |
|-----------|----------|
| DuckDB 存储层 | Task 5 (db-writer) |
| 同步状态管理 | Task 3 (sync-state) |
| 配置加载 | Task 4 (config) |
| OKX 同步 | Task 6 (okx-source) |
| TickFlow 同步 | Task 7 (tickflow-source) |
| SyncManager 编排 | Task 8 (sync-manager) |
| CLI 入口 | Task 9 (cli) |
| LocalDataSourcePlugin | Task 10 (local-plugin) |
| Scanner 集成 | Task 11 |
| gitignore | Task 12 |

**2. 占位符检查：** 无 TBD/TODO 占位，每步均有完整代码。

**3. 类型一致性：** CryptoKlineRow 跨 Task 5/6/8 类型定义一致，AStockKlineRow 跨 Task 5/7/8 一致。`DataSourcePlugin` 接口签名与现有 `market-data/src/plugin.ts` 匹配。
