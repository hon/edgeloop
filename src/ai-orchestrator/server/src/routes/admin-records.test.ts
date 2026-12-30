/**
 * SyncRecordManager 和 deepEqualParams 独立单元测试。
 *
 * 与 admin.test.ts 分离，避免 node:fs vi.mock 干扰文件 I/O。
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Mock sync-engine 依赖以允许 import admin.ts
vi.mock('@hon/edgeloop-market-data-sync', () => ({
  SyncManager: class { static registerSource = vi.fn() },
  SyncStateManager: class { constructor() {} },
  DuckDBWriter: class { constructor() {} },
  loadConfig: vi.fn(() => ({ exchanges: {} })),
  loadConfigFromString: vi.fn(),
}))

vi.mock('@hon/edgeloop-errors', () => ({
  ErrorCodes: {},
}))

vi.mock('../middleware/auth', () => ({
  requireAuth: vi.fn((_req: unknown, _reply: unknown, done: () => void) => done()),
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    readdirSync: vi.fn(() => []),
    statSync: vi.fn(() => ({ size: 0, mtime: new Date() })),
  }
})

// 动态导入，确保在 vi.mock 环境外加载
const admin = await import('../routes/admin')
const { deepEqualParams, SyncRecordManager } = admin

describe('deepEqualParams', () => {
  it('完全相同简单对象应返回 true', () => {
    const a = { exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] }
    const b = { exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] }
    expect(deepEqualParams(a, b)).toBe(true)
  })

  it('key 数量不同应返回 false', () => {
    const a = { exchange: 'OKX', mode: 'full' }
    const b = { exchange: 'OKX', mode: 'full', dataType: 'kline' }
    expect(deepEqualParams(a, b)).toBe(false)
  })

  it('值不同应返回 false', () => {
    const a = { exchange: 'OKX', mode: 'full' }
    const b = { exchange: 'OKX', mode: 'incremental' }
    expect(deepEqualParams(a, b)).toBe(false)
  })

  it('数组内容相同应返回 true', () => {
    const a = { intervals: ['1h', '1D'] }
    const b = { intervals: ['1h', '1D'] }
    expect(deepEqualParams(a, b)).toBe(true)
  })

  it('数组内容不同应返回 false', () => {
    const a = { intervals: ['1h', '1D'] }
    const b = { intervals: ['1D', '1h'] }
    expect(deepEqualParams(a, b)).toBe(false) // 顺序敏感
  })

  it('undefined 值被过滤后仍可匹配', () => {
    const a = { exchange: 'OKX', mode: 'full', dataType: undefined }
    const b = { exchange: 'OKX', mode: 'full' }
    expect(deepEqualParams(a as any, b as any)).toBe(true)
  })
})

describe('SyncRecordManager', () => {
  let testPath: string
  let manager: InstanceType<typeof SyncRecordManager>

  beforeEach(() => {
    testPath = join(tmpdir(), `test-sync-records-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.json`)
    manager = new SyncRecordManager(testPath)
  })

  afterEach(() => {
    try { unlinkSync(testPath) } catch { /* 忽略 */ }
  })

  it('新实例 getAll 返回空数组', () => {
    expect(manager.getAll()).toEqual([])
  })

  it('upsert 新 params 追加记录', () => {
    const record = manager.upsert({ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] })
    expect(record.state).toBe('running')
    expect(manager.getAll()).toHaveLength(1)
  })

  it('upsert 相同 params 覆盖旧记录（state 重置为 running）', () => {
    const first = manager.upsert({ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] })
    // 模拟同步完成 → state 变为 completed
    manager.updateState(first.id, 'completed')
    expect(manager.getAll()[0].state).toBe('completed')

    // 再次 upsert 相同 params → 覆盖，state 归位 running
    const second = manager.upsert({ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] })
    expect(second.state).toBe('running')
    expect(manager.getAll()).toHaveLength(1) // 不追加新记录
  })

  it('upsert 不同 params 各自独立', () => {
    manager.upsert({ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] })
    manager.upsert({ exchange: 'TICKFLOW', mode: 'incremental', dataType: 'kline', intervals: ['1D'] })
    expect(manager.getAll()).toHaveLength(2)
  })

  it('updateState 更新 state 和 updatedAt', () => {
    const record = manager.upsert({ exchange: 'OKX', mode: 'full' })
    const beforeUpdate = record.updatedAt

    manager.updateState(record.id, 'paused')
    const updated = manager.getAll()[0]
    expect(updated.state).toBe('paused')
    expect(updated.updatedAt).toBeGreaterThanOrEqual(beforeUpdate)
  })

  it('updateState 不存在的 id 静默忽略', () => {
    expect(() => manager.updateState('nonexistent', 'paused')).not.toThrow()
  })

  it('文件读写往返一致（真实文件 I/O）', () => {
    manager.upsert({ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] })
    // 重新从文件加载
    const manager2 = new SyncRecordManager(testPath)
    expect(manager2.getAll()).toHaveLength(1)
    expect(manager2.getAll()[0].params.exchange).toBe('OKX')
  })

  it('文件不存在时创建空结构而不报错', () => {
    const nonExistentPath = join(tmpdir(), `nonexistent-${Date.now()}.json`)
    const m = new SyncRecordManager(nonExistentPath)
    expect(m.getAll()).toEqual([])
  })
})
