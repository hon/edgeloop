import { describe, it, expect, vi } from 'vitest'
import { parseInstrument, ArchiveService } from '../src/archive/archive-service'
import type { Writer } from '../src/sink/writer'

/** 构造一个假的 postgres.js Sql 实例，记录调用并回放预设结果 */
function fakeSql(handler: (strings: TemplateStringsArray, ...values: unknown[]) => unknown[][]) {
  const fn = vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => handler(strings, ...values)) as unknown
  // postgres.js 模板标签返回一个「可 await 的数组」（带 then）
  const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const rows = handler(strings, ...values)
    const result = rows as unknown[]
    return Object.assign(result, { then: (res: (v: unknown[]) => void) => res(result) })
  }
  return { tag: tag as never, mock: fn as unknown as ReturnType<typeof vi.fn> }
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
