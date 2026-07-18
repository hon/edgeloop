import { describe, it, expect, vi } from 'vitest'
import { parseInstrument, ArchiveService } from '../src/archive/archive-service'
import type { Writer } from '../src/sink/writer'
import type { TradingEngineArchiveClient } from '../src/archive/engine-client'
import type { FillInfo, OrderHistoryInfo } from '../src/archive/types'

/** 构造一个假的 postgres.js Sql 实例，记录调用并回放预设结果 */
function fakeSql(
  handler: (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => unknown[] | { rows: unknown[]; count?: number },
) {
  // postgres.js 模板标签返回 Promise（带 count 属性挂在 resolved value 上）
  const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const out = handler(strings, ...values)
    const rows = Array.isArray(out) ? out : out.rows
    const count = Array.isArray(out) ? undefined : out.count
    const result = rows as unknown[]
    if (count !== undefined) (result as unknown as { count: number }).count = count
    return Promise.resolve(result)
  }
  // sql.json(v) 原样返回（构造 raw_json / metadata 的 JSONB）
  const sqlProxy = Object.assign(tag, { json: (v: unknown) => v })
  return {
    tag: sqlProxy as never,
    mock: sqlProxy as unknown as ReturnType<typeof vi.fn>,
  }
}

/** 用假 sql 构造假 Writer */
function makeWriter(sqlTag: unknown): Writer {
  return { getSql: () => sqlTag } as unknown as Writer
}

describe('parseInstrument', () => {
  it('永续合约 instId 解析', () => {
    expect(parseInstrument('PUMP-USDT-SWAP')).toEqual({
      exchange: 'OKX',
      symbol: 'PUMP-USDT',
      marketType: 'crypto',
      instrumentType: 'perpetual',
    })
  })

  it('现货 instId 解析（无后缀默认 spot）', () => {
    expect(parseInstrument('BTC-USDT')).toEqual({
      exchange: 'OKX',
      symbol: 'BTC-USDT',
      marketType: 'crypto',
      instrumentType: 'spot',
    })
  })

  it('期货 instId 解析', () => {
    expect(parseInstrument('ETH-USD-FUTURES')).toEqual({
      exchange: 'OKX',
      symbol: 'ETH-USD',
      marketType: 'crypto',
      instrumentType: 'future',
    })
  })

  it('未知后缀回退 spot', () => {
    // ponytail: 期权等未列后缀按默认 spot，保留原始 instId 作 symbol
    expect(parseInstrument('XYZ-ABC')).toEqual({
      exchange: 'OKX',
      symbol: 'XYZ-ABC',
      marketType: 'crypto',
      instrumentType: 'spot',
    })
  })

  it('结果带进程内缓存', () => {
    const a = parseInstrument('BTC-USDT-SWAP')
    const b = parseInstrument('BTC-USDT-SWAP')
    expect(a).toBe(b)
  })
})

describe('ArchiveService.resolveInstrumentId', () => {
  it('instruments 已存在时直接返回 id', async () => {
    const { tag } = fakeSql((strings) => {
      const sql = strings.join('?')
      if (sql.includes('SELECT id FROM instruments')) return [{ id: 'uuid-existing' }]
      return []
    })
    const svc = new ArchiveService(makeWriter(tag))
    const id = await svc.resolveInstrumentId('PUMP-USDT-SWAP')
    expect(id).toBe('uuid-existing')
  })

  it('instruments 不存在则最小 upsert 并返回新 id', async () => {
    const { tag } = fakeSql((strings) => {
      const sql = strings.join('?')
      if (sql.includes('SELECT id FROM instruments')) return [] // 首次查询未命中
      if (sql.includes('INSERT INTO instruments')) return [{ id: 'uuid-new' }] // upsert 返回
      return []
    })
    const svc = new ArchiveService(makeWriter(tag))
    const id = await svc.resolveInstrumentId('NEWCOIN-USDT-SWAP')
    expect(id).toBe('uuid-new')
  })

  it('并发竞态下 upsert 未返回时回查', async () => {
    const { tag } = fakeSql((strings) => {
      const sql = strings.join('?')
      if (sql.includes('SELECT id FROM instruments') && sql.includes('AND symbol')) {
        // 首次查未命中；回查命中（通过调用次数区分）
        const calls = (tag as unknown as { _c?: number })._c ?? 0
        ;(tag as unknown as { _c?: number })._c = calls + 1
        return calls === 0 ? [] : [{ id: 'uuid-retry' }]
      }
      if (sql.includes('INSERT INTO instruments')) return [] // upsert 被并发方抢先，未返回
      return []
    })
    const svc = new ArchiveService(makeWriter(tag))
    const id = await svc.resolveInstrumentId('RACE-USDT-SWAP')
    expect(id).toBe('uuid-retry')
  })
})

describe('ArchiveService.syncFills', () => {
  /** 构造内存版 fake Sql，真实记录 trade_fills / instruments 以保证幂等语义可验证 */
  function inMemorySql() {
    const instruments = new Map<string, string>()
    const fills = new Set<string>() // `${instrument_id}:${trade_id}`
    const calls: { sql: string; values: unknown[] }[] = []

    const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?').replace(/\s+/g, ' ').trim()
      calls.push({ sql, values })
      let result: unknown[]
      // SELECT id FROM instruments
      if (sql.includes('SELECT id FROM instruments')) {
        const symbol = values[1] as string
        const id = instruments.get(symbol)
        result = id ? [{ id }] : []
      }
      // INSERT INTO instruments (upsert 最小行)
      else if (sql.includes('INSERT INTO instruments')) {
        const symbol = values[1] as string
        const id = `inst-${symbol}`
        if (!instruments.has(symbol)) instruments.set(symbol, id)
        result = [{ id }]
      }
      // INSERT INTO trade_fills (幂等 upsert)
      else if (sql.includes('INSERT INTO trade_fills')) {
        // 函数式调用 sql(rows, ...cols)：行数组是第一个参数 strings
        // 模板标签调用 sql`... ${片段}`：行数组是 values[0]
        const rows = (Array.isArray(strings) && !('raw' in strings)
          ? strings
          : values[0]) as Array<Record<string, unknown>>
        let inserted = 0
        for (const r of rows) {
          const key = `${r.instrument_id}:${r.trade_id}`
          if (!fills.has(key)) {
            fills.add(key)
            inserted++
          }
        }
        result = []
        // count 挂在 resolved value（数组）上，使 await 后能读到实际写入数
        ;(result as unknown as { count: number }).count = inserted
      }
      // 其余 SQL 返回空数组
      else {
        result = []
      }
      return Promise.resolve(result)
    }

    // postgres.js 兼容：
    // - 模板标签 sql`...` → tag(strings, ...values)（strings[0] 是 SQL 字符串片段）
    // - 函数式调用 sql(rows, ...cols) → 直接返回行数组（strings 是对象数组），
    //   使外层 INSERT 模板的 values[0] 即为原始行数组
    // - sql.json(v) → 原样返回（构造 raw_json / metadata 的 JSONB）
    const sqlProxy = Object.assign(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (Array.isArray(strings) && typeof (strings as unknown[])[0] === 'object') {
          return strings
        }
        return tag(strings, ...values)
      },
      { json: (v: unknown) => v },
    )
    return {
      tag: sqlProxy as never,
      calls,
      instruments,
      fills,
    }
  }

  /** 用预设 FillInfo 列表构造 mock gRPC 客户端 */
  function makeClient(fills: FillInfo[]): TradingEngineArchiveClient {
    return {
      getFills: vi.fn(async () => fills),
      close: vi.fn(),
    } as unknown as TradingEngineArchiveClient
  }

  const sampleFills: FillInfo[] = [
    {
      instId: 'PUMP-USDT-SWAP',
      tradeId: 'T1',
      orderId: 'O1',
      side: 'buy',
      fillPx: '1.5',
      fillQty: '10',
      fillTime: 1_700_000_000_000,
      fee: '0.01',
      feeCcy: 'USDT',
      pnl: '0',
      posSide: 'long',
    },
    {
      instId: 'BTC-USDT-SWAP',
      tradeId: 'T2',
      orderId: 'O2',
      side: 'sell',
      fillPx: '60000',
      fillQty: '0.1',
      fillTime: 1_700_000_100_000,
      fee: '0.5',
      feeCcy: 'USDT',
      pnl: '12.3',
      posSide: 'short',
    },
  ]

  it('正常同步：拉取 → 解析标的 → 写入 trade_fills', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const written = await svc.syncFills(makeClient(sampleFills), 1_700_000_200_000)

    expect(written).toBe(2)
    expect(mem.fills.size).toBe(2)
    // instruments 被自动 upsert（两条不同标的）
    expect(mem.instruments.size).toBe(2)
    // 验证时间窗口：调用 getFills 时 begin = now - 2天
    const client = makeClient(sampleFills)
    await svc.syncFills(client, 1_700_000_200_000)
    const getFillsArg = (client.getFills as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { begin: number }
    expect(getFillsArg.begin).toBe(1_700_000_200_000 - 2 * 24 * 60 * 60 * 1000)
  })

  it('幂等：同一批数据同步两次只落 1 行', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const first = await svc.syncFills(makeClient(sampleFills))
    const second = await svc.syncFills(makeClient(sampleFills))

    expect(first).toBe(2)
    expect(second).toBe(0) // DO NOTHING 冲突忽略，实际写入 0
    expect(mem.fills.size).toBe(2)
  })

  it('不同标的同名 trade_id 不冲突，各写 1 行', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const fills: FillInfo[] = [
      { ...sampleFills[0], instId: 'AAA-USDT-SWAP', tradeId: 'SAME' },
      { ...sampleFills[0], instId: 'BBB-USDT-SWAP', tradeId: 'SAME' },
    ]
    const written = await svc.syncFills(makeClient(fills))
    expect(written).toBe(2)
    expect(mem.fills.size).toBe(2) // 两行均写入，UNIQUE 含 instrument_id 维度
  })

  it('字段映射：fill_time 为 Date、raw_json 含原 FillInfo', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    await svc.syncFills(makeClient(sampleFills))

    const insertCall = mem.calls.find((c) => c.sql.includes('INSERT INTO trade_fills'))!
    const rows = insertCall.values[0] as Array<Record<string, unknown>>
    const pump = rows.find((r) => r.trade_id === 'T1')!
    expect(pump.fill_time).toBeInstanceOf(Date)
    expect((pump.fill_time as Date).getTime()).toBe(1_700_000_000_000)
    expect(pump.raw_json).toMatchObject({ instId: 'PUMP-USDT-SWAP', tradeId: 'T1' })
    expect(pump.fill_px).toBe('1.5') // Decimal 字符串透传
  })

  it('脏 fillTime（空串/undefined）不抛错，fill_time 置 null', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const fills: FillInfo[] = [
      { ...sampleFills[0], tradeId: 'T-DIRTY', fillTime: '' as unknown as number },
      { ...sampleFills[0], tradeId: 'T-NULL', fillTime: undefined as unknown as number },
    ]
    // 不应抛 RangeError: Invalid time value（脏数据置 null 而非崩溃）
    await expect(svc.syncFills(makeClient(fills))).resolves.not.toThrow()
    const insertCall = mem.calls.find((c) => c.sql.includes('INSERT INTO trade_fills'))!
    const rows = insertCall.values[0] as Array<Record<string, unknown>>
    const dirty = rows.find((r) => r.trade_id === 'T-DIRTY')!
    const nullCase = rows.find((r) => r.trade_id === 'T-NULL')!
    expect(dirty.fill_time).toBeNull()
    expect(nullCase.fill_time).toBeNull()
  })

  it('空响应直接返回 0，不写库', async () => {
    const mem = inMemorySql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const written = await svc.syncFills(makeClient([]))
    expect(written).toBe(0)
    expect(mem.fills.size).toBe(0)
  })
})

describe('ArchiveService.syncOrders', () => {
  /** 内存版 fake Sql，支持 trade_orders 的 DO UPDATE 幂等语义 */
  function inMemoryOrdersSql() {
    const instruments = new Map<string, string>()
    // `${instrument_id}:${order_id}` → 当前行（含 state），用于验证 DO UPDATE
    const orders = new Map<string, Record<string, unknown>>()
    const calls: { sql: string; values: unknown[] }[] = []

    const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?').replace(/\s+/g, ' ').trim()
      calls.push({ sql, values })
      let result: unknown[]
      if (sql.includes('SELECT id FROM instruments')) {
        const symbol = values[1] as string
        const id = instruments.get(symbol)
        result = id ? [{ id }] : []
      } else if (sql.includes('INSERT INTO instruments')) {
        const symbol = values[1] as string
        const id = `inst-${symbol}`
        if (!instruments.has(symbol)) instruments.set(symbol, id)
        result = [{ id }]
      } else if (sql.includes('INSERT INTO trade_orders')) {
        const rows = (Array.isArray(strings) && !('raw' in strings)
          ? strings
          : values[0]) as Array<Record<string, unknown>>
        let touched = 0
        for (const r of rows) {
          const key = `${r.instrument_id}:${r.order_id}`
          const existing = orders.get(key)
          if (!existing) {
            orders.set(key, { ...r })
            touched++
          } else {
            // DO UPDATE：以 EXCLUDED 值覆盖可变列，保持幂等更新语义
            orders.set(key, { ...existing, ...r, instrument_id: existing.instrument_id, order_id: existing.order_id })
            // 状态变化视为一次有效更新（touched 计入，使 count 语义与 PG 一致）
            if (existing.state !== r.state) touched++
          }
        }
        result = []
        ;(result as unknown as { count: number }).count = touched
      } else {
        result = []
      }
      return Promise.resolve(result)
    }

    const sqlProxy = Object.assign(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (Array.isArray(strings) && typeof (strings as unknown[])[0] === 'object') {
          return strings
        }
        return tag(strings, ...values)
      },
      { json: (v: unknown) => v },
    )
    return { tag: sqlProxy as never, calls, instruments, orders }
  }

  function makeClient(orders: OrderHistoryInfo[]): TradingEngineArchiveClient {
    return {
      getOrdersHistory: vi.fn(async () => orders),
      close: vi.fn(),
    } as unknown as TradingEngineArchiveClient
  }

  const sampleOrders: OrderHistoryInfo[] = [
    {
      instId: 'PUMP-USDT-SWAP',
      orderId: 'O1',
      side: 'buy',
      posSide: 'long',
      orderType: 'limit',
      sz: '100',
      px: '1.5',
      fillSz: '50',
      avgPx: '1.49',
      state: 'live',
      category: 'normal',
      cTime: 1_700_000_000_000,
      uTime: 1_700_000_050_000,
      pnl: '0',
      fillFee: '0.01',
      fillFeeCcy: 'USDT',
      lever: '10',
      exchange: 'OKX',
    },
    {
      instId: 'BTC-USDT-SWAP',
      orderId: 'O2',
      side: 'sell',
      posSide: 'short',
      orderType: 'market',
      sz: '0.1',
      px: '',
      fillSz: '0.1',
      avgPx: '60000',
      state: 'filled',
      category: 'normal',
      cTime: 1_700_000_100_000,
      uTime: 1_700_000_150_000,
      pnl: '12.3',
      fillFee: '0.5',
      fillFeeCcy: 'USDT',
      lever: '5',
      exchange: 'OKX',
    },
  ]

  it('正常同步：拉取 → 解析标的 → 写入 trade_orders', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const written = await svc.syncOrders(makeClient(sampleOrders), 1_700_000_200_000)

    expect(written).toBe(2)
    expect(mem.orders.size).toBe(2)
    // instruments 自动 upsert
    expect(mem.instruments.size).toBe(2)
    // 验证时间窗口：begin = now - 30天
    const client = makeClient(sampleOrders)
    await svc.syncOrders(client, 1_700_000_200_000)
    const arg = (client.getOrdersHistory as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { begin: number }
    expect(arg.begin).toBe(1_700_000_200_000 - 30 * 24 * 60 * 60 * 1000)
  })

  it('幂等更新：同订单状态变化仅 1 行，state 被更新', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const first = await svc.syncOrders(makeClient(sampleOrders))
    expect(first).toBe(2)

    // 第二次同步：O1 状态从 live 变为 filled
    const updated = sampleOrders.map((o) =>
      o.orderId === 'O1' ? { ...o, state: 'filled', fillSz: '100', avgPx: '1.5' } : o,
    )
    await svc.syncOrders(makeClient(updated))
    expect(mem.orders.size).toBe(2) // 仍只有 2 行，无重复
    const o1 = [...mem.orders.values()].find((r) => r.order_id === 'O1')!
    expect(o1.state).toBe('filled') // DO UPDATE 生效
    expect(o1.fill_sz).toBe('100')
  })

  it('字段映射：c_time/u_time 为 Date、lever 转 INTEGER、原始值存 raw_json', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    await svc.syncOrders(makeClient(sampleOrders))

    const insertCall = mem.calls.find((c) => c.sql.includes('INSERT INTO trade_orders'))!
    const rows = insertCall.values[0] as Array<Record<string, unknown>>
    const pump = rows.find((r) => r.order_id === 'O1')!
    expect(pump.c_time).toBeInstanceOf(Date)
    expect((pump.c_time as Date).getTime()).toBe(1_700_000_000_000)
    expect(pump.u_time).toBeInstanceOf(Date)
    expect(pump.lever).toBe(10) // '10' → 10
    expect(pump.raw_json).toMatchObject({ instId: 'PUMP-USDT-SWAP', orderId: 'O1' })
    // 可空字段：px 空字符串 → null
    const btc = rows.find((r) => r.order_id === 'O2')!
    expect(btc.px).toBeNull()
  })

  it('lever 非数字兜底为 null', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const orders: OrderHistoryInfo[] = [{ ...sampleOrders[0], orderId: 'O9', lever: 'abc' }]
    await svc.syncOrders(makeClient(orders))
    const row = [...mem.orders.values()][0]!
    expect(row.lever).toBeNull()
  })

  it('脏时间字段（空串/undefined）不抛错，对应列置 null', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const orders: OrderHistoryInfo[] = [
      { ...sampleOrders[0], orderId: 'O-DIRTY', cTime: '' as unknown as number, uTime: undefined },
    ]
    // 不应抛 RangeError: Invalid time value
    await expect(svc.syncOrders(makeClient(orders))).resolves.not.toThrow()
    const row = [...mem.orders.values()][0]!
    expect(row.c_time).toBeNull()
    expect(row.u_time).toBeNull()
  })

  it('合法毫秒 c_time/u_time 正确转为 Date', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const orders: OrderHistoryInfo[] = [
      { ...sampleOrders[0], orderId: 'O-OK', cTime: 1_700_000_000_000, uTime: 1_700_000_050_000 },
    ]
    await svc.syncOrders(makeClient(orders))
    const row = [...mem.orders.values()][0]!
    expect(row.c_time).toBeInstanceOf(Date)
    expect((row.c_time as Date).getTime()).toBe(1_700_000_000_000)
    expect((row.u_time as Date).getTime()).toBe(1_700_000_050_000)
  })

  it('不同标的同名 order_id 不冲突，各写 1 行', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const orders: OrderHistoryInfo[] = [
      { ...sampleOrders[0], instId: 'AAA-USDT-SWAP', orderId: 'SAME' },
      { ...sampleOrders[0], instId: 'BBB-USDT-SWAP', orderId: 'SAME' },
    ]
    const written = await svc.syncOrders(makeClient(orders))
    expect(written).toBe(2)
    expect(mem.orders.size).toBe(2)
  })

  it('空响应返回 0，不写库', async () => {
    const mem = inMemoryOrdersSql()
    const svc = new ArchiveService(makeWriter(mem.tag))
    const written = await svc.syncOrders(makeClient([]))
    expect(written).toBe(0)
    expect(mem.orders.size).toBe(0)
  })
})

describe('ArchiveService 频率限制', () => {
  /** 构造只返回空列表的 client，避免触发实际写库，聚焦限流计数 */
  function emptyClient(): TradingEngineArchiveClient {
    return {
      getFills: vi.fn(async () => []),
      getOrdersHistory: vi.fn(async () => []),
      close: vi.fn(),
    } as unknown as TradingEngineArchiveClient
  }

  it('未超阈值时 syncFills 正常执行', async () => {
    const { tag } = fakeSql(() => [])
    // rateLimitPerMin=3，调用 3 次均不超阈值
    const svc = new ArchiveService(makeWriter(tag), { rateLimitPerMin: 3 })
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).resolves.toBe(0)
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).resolves.toBe(0)
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).resolves.toBe(0)
  })

  it('超阈值时后续调用抛 RateLimitError', async () => {
    const { tag } = fakeSql(() => [])
    const svc = new ArchiveService(makeWriter(tag), { rateLimitPerMin: 2 })
    await svc.syncFills(emptyClient(), 1_700_000_000_000)
    await svc.syncFills(emptyClient(), 1_700_000_000_000)
    // 第 3 次超过阈值（2/分钟），应抛错
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).rejects.toThrow(/频率超限/)
  })

  it('resetRateLimit 后计数清零可继续调用', async () => {
    const { tag } = fakeSql(() => [])
    const svc = new ArchiveService(makeWriter(tag), { rateLimitPerMin: 1 })
    await svc.syncFills(emptyClient(), 1_700_000_000_000)
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).rejects.toThrow(/频率超限/)
    svc.resetRateLimit()
    await expect(svc.syncFills(emptyClient(), 1_700_000_000_000)).resolves.toBe(0)
  })
})
