## 1. schema.ts — 增加 instruments 表定义

**上下文**：在 `SCHEMA_SQL` 追加 `instruments` 建表语句，导出 `INSTRUMENTS_COLUMNS` 常量和 `InstrumentsRow` 接口。

编辑 `src/data-storage/sync-engine/src/sink/schema.ts`：

1. 在 `STRATEGIES_COLUMNS` 后增加 `INSTRUMENTS_COLUMNS`：
```ts
/** instruments 表全部字段名（snake_case，与建表 SQL 一致） */
export const INSTRUMENTS_COLUMNS = [
  'id',
  'exchange',
  'symbol',
  'market_type',
  'instrument_type',
  'name',
  'status',
  'metadata',
  'created_at',
]
```

2. 在 SCHEMA_SQL 的 strategies 建表后追加：
```sql
CREATE TABLE IF NOT EXISTS instruments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exchange          VARCHAR(64)  NOT NULL,
    symbol            VARCHAR(64)  NOT NULL,
    market_type       VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'a-stock')),
    instrument_type   VARCHAR(16)  NOT NULL CHECK (instrument_type IN ('spot', 'perpetual', 'future', 'option')),
    name              VARCHAR(256),
    status            VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'delisted')),
    metadata          JSONB        NOT NULL DEFAULT '{}',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (exchange, symbol)
);
```

3. 在 `AKlineRow` / `StrategyRow` 后增加 `InstrumentsRow` 接口：
```ts
/**
 * 标的元数据行结构。
 *
 * 对应 `instruments` 表的一行，作为所有交易标的的统一元数据真相源。
 */
export interface InstrumentsRow {
  /** UUID */
  id?: string
  /** 交易所标识 */
  exchange: string
  /** 标的代码/交易对 */
  symbol: string
  /** 市场类型（crypto / a-stock） */
  marketType: string
  /** 合约类型（spot / perpetual / future / option） */
  instrumentType: string
  /** 可读名称（如"贵州茅台"，可选） */
  name: string | null
  /** 状态（active / inactive / delisted） */
  status: string
  /** 扩展元数据 */
  metadata: Record<string, unknown>
  /** 创建时间 */
  createdAt: string
}
```

4. 更新 `parseExpectedSchema` 测试期望数：`expect(tables.size).toBe(12)`（原为 11）

**验证**：`pnpm --filter @hon/edgeloop/market-data-sync test` 跑 schema 测试

## 2. migration — 新建 002-instruments.sql

**上下文**：新增独立迁移文件，PgWriter.initialize() 会按文件名升序自动执行。

新建 `src/data-storage/sync-engine/migrations/002-instruments.sql`：
```sql
-- 002-instruments.sql: 标的元数据表
-- 幂等：使用 CREATE TABLE IF NOT EXISTS

CREATE TABLE IF NOT EXISTS instruments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exchange          VARCHAR(64)  NOT NULL,
    symbol            VARCHAR(64)  NOT NULL,
    market_type       VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'a-stock')),
    instrument_type   VARCHAR(16)  NOT NULL CHECK (instrument_type IN ('spot', 'perpetual', 'future', 'option')),
    name              VARCHAR(256),
    status            VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'delisted')),
    metadata          JSONB        NOT NULL DEFAULT '{}',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (exchange, symbol)
);
```

**验证**：`pnpm --filter @hon/edgeloop/market-data-sync test` 确认不破坏迁移测试

## 3. DbWriter 接口 — 增加 insertInstruments

**上下文**：`src/data-storage/sync-engine/src/sink/types.ts` 的 `DbWriter` 接口新增方法。

编辑 `src/data-storage/sync-engine/src/sink/types.ts`：

1. import 增加 `InstrumentsRow`：
```ts
import type { CryptoKlineRow, AKlineRow, InstrumentsRow } from './schema'
```

2. 在 `insertPytdxCategory` 后、`getMaxTimestamp` 前增加：
```ts
/** 批量插入标的元数据 */
insertInstruments(rows: InstrumentsRow[]): Promise<void>
```

**验证**：TypeScript 编译检查（`pnpm --filter @hon/edgeloop/market-data-sync build`）

## 4. PgWriter — 实现 insertInstruments

**上下文**：`src/data-storage/sync-engine/src/sink/pg-writer.ts` 实现新增方法。

1. 在 `PYTDX_CATEGORY_COLUMNS` 后增加：
```ts
/** instruments 插入列名 */
const INSTRUMENTS_COLUMNS = [
  'id', 'exchange', 'symbol', 'market_type', 'instrument_type',
  'name', 'status', 'metadata', 'created_at',
] as const
```

2. import 增加 `InstrumentsRow`：
```ts
import type { CryptoKlineRow, AKlineRow, InstrumentsRow } from './schema'
```

3. 在 `insertPytdxCategory` 后、`getSql` 前增加实现：
```ts
async insertInstruments(rows: InstrumentsRow[]): Promise<void> {
  if (rows.length === 0) return
  const batches = chunkRows(rows, INSTRUMENTS_COLUMNS.length)
  for (const batch of batches) {
    const values = batch.map(r => ({
      id: r.id ?? undefined,
      exchange: r.exchange,
      symbol: r.symbol,
      market_type: r.marketType,
      instrument_type: r.instrumentType,
      name: r.name,
      status: r.status,
      metadata: r.metadata ? this.sql.json(r.metadata) : undefined,
      created_at: r.createdAt,
    }))
    await this.sql`
      INSERT INTO instruments ${this.sql(values, ...INSTRUMENTS_COLUMNS)}
      ON CONFLICT (exchange, symbol) DO NOTHING
    `
  }
}
```

**验证**：`pnpm --filter @hon/edgeloop/market-data-sync build`

## 5. schema.test.ts — 添加 instruments 测试

**上下文**：为新增的表添加测试覆盖。

编辑 `src/data-storage/sync-engine/test/schema.test.ts`：

1. 在 import 中增加 `INSTRUMENTS_COLUMNS`、`InstrumentsRow`

2. 在 `describe('SCHEMA_SQL')` 中增加：
```ts
it('包含 instruments 建表语句', () => {
  expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS instruments')
})
```

3. 更新 `parseExpectedSchema` 测试：`expect(tables.size).toBe(12)`

4. 在 `STRATEGIES_COLUMNS` describe 后新增：
```ts
describe('INSTRUMENTS_COLUMNS', () => {
  it('包含 instruments 全部字段名', () => {
    expect(INSTRUMENTS_COLUMNS).toContain('id')
    expect(INSTRUMENTS_COLUMNS).toContain('exchange')
    expect(INSTRUMENTS_COLUMNS).toContain('symbol')
    expect(INSTRUMENTS_COLUMNS).toContain('market_type')
    expect(INSTRUMENTS_COLUMNS).toContain('instrument_type')
    expect(INSTRUMENTS_COLUMNS).toContain('name')
    expect(INSTRUMENTS_COLUMNS).toContain('status')
    expect(INSTRUMENTS_COLUMNS).toContain('metadata')
    expect(INSTRUMENTS_COLUMNS).toContain('created_at')
  })

  it('字段名与建表语句列名一致', () => {
    for (const col of INSTRUMENTS_COLUMNS) {
      expect(SCHEMA_SQL).toContain(col)
    }
  })
})

describe('InstrumentsRow 类型', () => {
  it('类型可被引用', () => {
    const row: InstrumentsRow = {
      exchange: 'OKX',
      symbol: 'BTC/USDT',
      marketType: 'crypto',
      instrumentType: 'spot',
      name: null,
      status: 'active',
      metadata: {},
      createdAt: '2026-07-07T00:00:00Z',
    }
    expect(row.exchange).toBe('OKX')
    expect(row.instrumentType).toBe('spot')
  })
})
```

**验证**：`pnpm --filter @hon/edgeloop/market-data-sync test`

## 6. 自检清单

- [ ] spec coverage：instruments 表结构、DbWriter 接口、SCHEMA_SQL 同步三个需求的每个 scenario 是否有测试覆盖？
- [ ] placeholder scan：确认无 "// TODO" 或占位实现遗留
- [ ] type consistency：`InstrumentsRow.id` 为 `string?`（UUID，写入时可选）、`metadata` 为 `Record<string, unknown>` 与 JSONB 对应
- [ ] 迁移文件幂等：`CREATE TABLE IF NOT EXISTS`、`ON CONFLICT DO NOTHING`
- [ ] `parseExpectedSchema` 期望值已更新（11→12）
