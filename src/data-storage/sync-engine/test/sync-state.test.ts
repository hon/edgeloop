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
    statePath = join(tmpDir, 'sync.state.json')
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
    manager.updateSession('OKX', 'BTC-USDT', '1D', 1000, 50)
    manager.updateSession('OKX', 'BTC-USDT', '1D', 2000, 30)
    const state = (manager as any).state
    expect(state.sessions['OKX']['BTC-USDT']['1D'].totalRows).toBe(80)
  })

  it('resetSession 清除会话', () => {
    manager.updateSession('OKX', 'BTC-USDT', '1D', 1000, 50)
    manager.resetSession('OKX', 'BTC-USDT', '1D')
    expect(manager.getLastTimestamp('OKX', 'BTC-USDT', '1D')).toBe(0)
  })

  describe('getEarliestIntervalSync', () => {
    it('多个 symbol 返回最早时间戳', () => {
      manager.updateSession('OKX', 'BTC-USDT', '1h', 1000, 10)
      manager.updateSession('OKX', 'ETH-USDT', '1h', 500, 10)
      expect(manager.getEarliestIntervalSync('OKX', '1h')).toBe(500)
    })

    it('无记录返回 undefined', () => {
      expect(manager.getEarliestIntervalSync('BINANCE', '1h')).toBeUndefined()
    })

    it('部分 symbol 有记录时返回有效值', () => {
      manager.updateSession('OKX', 'BTC-USDT', '1h', 1000, 10)
      expect(manager.getEarliestIntervalSync('OKX', '1h')).toBe(1000)
    })
  })
})
