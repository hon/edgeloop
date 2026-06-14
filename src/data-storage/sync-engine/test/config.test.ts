import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { loadConfig, loadConfigFromString } from '../src/config'

describe('loadConfig', () => {
  let tmpDir: string

  const validConfig = {
    exchanges: {
      OKX: {
        enabled: true,
        intervals: ['3m', '15m', '1h', '4h', '1D'],
        symbols: 'all',
        backfill: { batchSize: 300, maxConcurrent: 3 },
      },
      TICKFLOW: {
        enabled: true,
        intervals: ['1D'],
        symbols: 'all',
        backfill: { batchSize: 500, maxConcurrent: 5 },
      },
    },
  }

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'config-'))
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('加载合法配置返回完整对象', () => {
    const p = join(tmpDir, 'sync.config.json')
    writeFileSync(p, JSON.stringify(validConfig), 'utf-8')
    const cfg = loadConfig(p)
    expect(cfg.exchanges.OKX.enabled).toBe(true)
    expect(cfg.exchanges.OKX.intervals).toEqual(['3m', '15m', '1h', '4h', '1D'])
    expect(cfg.exchanges.OKX.backfill.batchSize).toBe(300)
    expect(cfg.exchanges.TICKFLOW.intervals).toEqual(['1D'])
  })

  it('文件不存在时抛出', () => {
    expect(() => loadConfig(join(tmpDir, 'nonexistent.json'))).toThrow('配置文件不存在')
  })

  it('缺少 exchanges 时抛出', () => {
    expect(() => loadConfigFromString(JSON.stringify({ foo: 'bar' }))).toThrow('缺少 exchanges')
  })

  it('缺少 intervals 时抛出', () => {
    expect(() => loadConfigFromString(JSON.stringify({
      exchanges: { OKX: { enabled: true, symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 1 } } },
    }))).toThrow('缺少 intervals')
  })
})

describe('autoSync 配置', () => {
  it('合法 autoSync（Crypto）通过验证', () => {
    const cfg = loadConfigFromString(JSON.stringify({
      exchanges: {
        OKX: {
          enabled: true,
          intervals: ['3m', '15m', '1h'],
          symbols: 'all',
          backfill: { batchSize: 300, maxConcurrent: 3 },
          autoSync: {
            enabled: true,
            minIntervalMs: { '3m': 1_800_000, '1h': 900_000 },
          },
        },
      },
    }))
    expect(cfg.exchanges.OKX.autoSync?.enabled).toBe(true)
    expect(cfg.exchanges.OKX.autoSync?.minIntervalMs?.['3m']).toBe(1_800_000)
  })

  it('合法 autoSync（A 股）通过验证', () => {
    const cfg = loadConfigFromString(JSON.stringify({
      exchanges: {
        TICKFLOW: {
          enabled: true,
          intervals: ['1D'],
          symbols: 'all',
          backfill: { batchSize: 500, maxConcurrent: 5 },
          autoSync: {
            enabled: true,
            marketType: 'a-stock',
            timezone: 'Asia/Shanghai',
            closeHour: 15,
            closeMinute: 0,
          },
        },
      },
    }))
    expect(cfg.exchanges.TICKFLOW.autoSync?.marketType).toBe('a-stock')
  })

  it('不传 autoSync 也合法（向后兼容）', () => {
    const cfg = loadConfigFromString(JSON.stringify({
      exchanges: {
        OKX: { enabled: true, intervals: ['1h'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 1 } },
      },
    }))
    expect(cfg.exchanges.OKX.autoSync).toBeUndefined()
  })
})
