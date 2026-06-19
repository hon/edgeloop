import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SyncManager } from '../src/sync-manager'
import { SyncStateManager } from '../src/sync-state'
import { DuckDBWriter } from '../src/sink/db-writer'
import type { DbWriter } from '../src/sink/types'
import type { SyncSource, CryptoRawRow } from '../src/source/base'
import type { SyncConfig } from '../src/config'

describe('SyncManager', () => {
  let tmpDir: string
  let dbPath: string
  let statePath: string
  let writer: DbWriter
  let state: SyncStateManager
  let config: SyncConfig

  const allMockRows: CryptoRawRow[] = [
    {
      timestampStart: 1000,
      open: 10,
      high: 11,
      low: 9,
      close: 10.5,
      volume: 100,
      quoteVolume: 0,
      tradesCount: 0,
      takerBuyVolume: 0,
      takerBuyQuote: 0,
      openInterest: 0,
      isComplete: true,
    },
    {
      timestampStart: 2000,
      open: 10.5,
      high: 12,
      low: 10,
      close: 11.5,
      volume: 200,
      quoteVolume: 0,
      tradesCount: 0,
      takerBuyVolume: 0,
      takerBuyQuote: 0,
      openInterest: 0,
      isComplete: true,
    },
  ]

  const mockSource: SyncSource = {
    exchange: 'MOCK',
    kind: 'crypto',
    connect: vi.fn().mockResolvedValue(undefined),
    fetchSymbols: vi.fn().mockResolvedValue(['SYM1', 'SYM2']),
    fetchKlines: vi.fn().mockImplementation(
      (_symbol: string, _interval: string, from: number, to: number) => {
        return Promise.resolve(
          allMockRows.filter(r => r.timestampStart >= from && r.timestampStart < to),
        )
      },
    ),
  }

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'sync-mgr-'))
    dbPath = join(tmpDir, 'test.db')
    statePath = join(tmpDir, 'sync.state.json')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()
    state = new SyncStateManager(statePath)

    config = {
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h', '1D'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 2 },
        },
      },
    }

    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  afterEach(() => {
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('同步后数据写入数据库', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run()
    expect(reports).toHaveLength(1)
    expect(reports[0].exchange).toBe('MOCK')
    expect(reports[0].totalRowsInserted).toBeGreaterThan(0)
  })

  it('增量同步只拉取新数据', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    await manager.run()

    // 模拟上次同步到 2000
    state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
    vi.mocked(mockSource.fetchKlines).mockClear()

    await manager.run()

    expect(vi.mocked(mockSource.fetchKlines)).toHaveBeenCalled()
    const callFrom = vi.mocked(mockSource.fetchKlines).mock.calls[0][2]
    expect(callFrom).toBe(2001)
  })

  it('未注册 source 时返回错误报告', async () => {
    const badConfig: SyncConfig = {
      exchanges: {
        UNREGISTERED: {
          enabled: true,
          intervals: ['1h'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 2 },
        },
      },
    }
    const manager = new SyncManager(badConfig, state, writer)
    const reports = await manager.run()
    expect(reports).toHaveLength(1)
    expect(reports[0].errors.length).toBeGreaterThan(0)
  })

  it('过滤 exchange 只同步指定数据源', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run('MOCK')
    expect(reports).toHaveLength(1)
    expect(reports[0].exchange).toBe('MOCK')
  })

  it('symbols 过滤只同步指定标的', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run(undefined, undefined, ['SYM1'])
    expect(reports).toHaveLength(1)
    expect(reports[0].symbolCount).toBe(1)
    const calls = vi.mocked(mockSource.fetchKlines).mock.calls
    const calledSymbols = [...new Set(calls.map(c => c[0]))]
    expect(calledSymbols).toEqual(['SYM1'])
    expect(calledSymbols).not.toContain('SYM2')
  })

  it('symbols 不传时同步全部标的', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run()
    const calls = vi.mocked(mockSource.fetchKlines).mock.calls
    const calledSymbols = [...new Set(calls.map(c => c[0]))]
    expect(calledSymbols).toContain('SYM1')
    expect(calledSymbols).toContain('SYM2')
  })

  it('指定不存在的 symbol 时静默忽略（symbolCount=0）', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    const reports = await manager.run(undefined, undefined, ['NONEXISTENT'])
    expect(reports).toHaveLength(1)
    expect(reports[0].symbolCount).toBe(0)
    expect(reports[0].totalRowsInserted).toBe(0)
  })

  it('full=true 时忽略已同步状态', async () => {
    SyncManager.registerSource('MOCK', () => mockSource)
    const manager = new SyncManager(config, state, writer)
    await manager.run()

    // 设置已同步状态
    state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
    vi.mocked(mockSource.fetchKlines).mockClear()

    // full 模式再次同步
    const reports = await manager.run(undefined, undefined, undefined, true)

    // fetchKlines 的 from 应是 0（重置了状态），而非 2001
    const callFrom = vi.mocked(mockSource.fetchKlines).mock.calls[0][2]
    expect(callFrom).toBe(0)
    // 确保数据实际写入数据库
    expect(reports[0].totalRowsInserted).toBeGreaterThan(0)
  })

  it('分页循环：多页数据全部写入并正确汇总', async () => {
    // 单 interval 配置，避免多 interval 干扰
    const singleIntvConfig: SyncConfig = {
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 2 },
        },
      },
    }
    // 模拟分页返回：第 1 页 2 条，第 2 页 1 条，第 3 页空
    const pageRows: CryptoRawRow[][] = [
      [
        { timestampStart: 2000, open: 11, high: 12, low: 10, close: 11, volume: 100, quoteVolume: 0, tradesCount: 0, takerBuyVolume: 0, takerBuyQuote: 0, openInterest: 0, isComplete: true },
        { timestampStart: 3000, open: 12, high: 13, low: 11, close: 12, volume: 200, quoteVolume: 0, tradesCount: 0, takerBuyVolume: 0, takerBuyQuote: 0, openInterest: 0, isComplete: true },
      ],
      [
        { timestampStart: 500, open: 8, high: 9, low: 7, close: 8.5, volume: 50, quoteVolume: 0, tradesCount: 0, takerBuyVolume: 0, takerBuyQuote: 0, openInterest: 0, isComplete: true },
      ],
    ]
    let pageIndex = 0
    const multiPageMock: SyncSource = {
      exchange: 'MOCK',
      kind: 'crypto',
      connect: vi.fn().mockResolvedValue(undefined),
      fetchSymbols: vi.fn().mockResolvedValue(['SYM1']),
      fetchKlines: vi.fn().mockImplementation(
        (_sym: string, _intv: string, from: number, to: number) => {
          if (pageIndex >= pageRows.length) return Promise.resolve([])
          const rows = pageRows[pageIndex].filter(r => r.timestampStart >= from && r.timestampStart < to)
          pageIndex++
          return Promise.resolve(rows)
        },
      ),
    }
    SyncManager.registerSource('MOCK', () => multiPageMock)
    const manager = new SyncManager(singleIntvConfig, state, writer)
    const reports = await manager.run()

    expect(reports[0].totalRowsInserted).toBe(3)
    // 第 1 页: 2 条，第 2 页: 1 条，第 3 页: 空（退出）
    expect(vi.mocked(multiPageMock.fetchKlines)).toHaveBeenCalledTimes(3)

    // 验证 session 状态汇总正确（最新时间戳=3000，累计条数=3）
    state.save() // 同步到文件以便读取全量状态
    const savedState = JSON.parse(require('node:fs').readFileSync(statePath, 'utf-8'))
    const session = savedState.sessions['MOCK']['SYM1']['1h']
    expect(session.lastTimestamp).toBe(3000)
    expect(session.totalRows).toBe(3)
  })

  it('增量同步不触发多余分页', async () => {
    // 单标的 + 单 interval 配置
    const singleConfig: SyncConfig = {
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 2 },
        },
      },
    }
    // 单标的 mock
    const singleSymbolMock: SyncSource = {
      exchange: 'MOCK',
      kind: 'crypto',
      connect: vi.fn().mockResolvedValue(undefined),
      fetchSymbols: vi.fn().mockResolvedValue(['SYM1']),
      fetchKlines: vi.fn().mockImplementation(
        (_sym: string, _intv: string, from: number, to: number) => {
          // 增量时 from > 0，过滤后应为空（模拟已全部同步）
          if (from > 0) return Promise.resolve([])
          return Promise.resolve(
            allMockRows.filter(r => r.timestampStart >= from && r.timestampStart < to),
          )
        },
      ),
    }
    SyncManager.registerSource('MOCK', () => singleSymbolMock)
    const manager = new SyncManager(singleConfig, state, writer)

    // 第一次同步（全量，可能触发分页）
    await manager.run()
    // 设置增量状态（模拟已同步到 2000）
    state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
    vi.mocked(singleSymbolMock.fetchKlines).mockClear()

    // 增量同步：from = 2001
    await manager.run()

    // fetchKlines 只被调用一次（增量区间数据为空，立即退出）
    expect(vi.mocked(singleSymbolMock.fetchKlines)).toHaveBeenCalledTimes(1)
    const callFrom = vi.mocked(singleSymbolMock.fetchKlines).mock.calls[0][2]
    expect(callFrom).toBe(2001)
  })
})
