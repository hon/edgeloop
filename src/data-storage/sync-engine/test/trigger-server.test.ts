import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { startTriggerServer } from '../src/archive/trigger-server'
import type { ArchiveService } from '../src/archive/archive-service'
import type { TradingEngineArchiveClient } from '../src/archive/engine-client'

/** 用假 ArchiveService 构造 trigger-server，避免真实连 PG/gRPC */
function makeFakeService(): ArchiveService {
  return {
    syncFills: vi.fn(async () => 5),
    syncOrders: vi.fn(async () => 3),
    resetRateLimit: vi.fn(),
  } as unknown as ArchiveService
}

describe('trigger-server', () => {
  let server: Server
  let port: number

  beforeAll(async () => {
    const svc = makeFakeService()
    const client = {} as TradingEngineArchiveClient
    server = await startTriggerServer(svc, client, 0) // 0 = 随机端口
    port = (server.address() as AddressInfo).port
  })

  afterAll(() => {
    server.close()
  })

  it('POST /trigger {type:"fills"} 调用 syncFills 并返回 written', async () => {
    const res = await fetch(`http://localhost:${port}/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'fills' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json() as { written: number }
    expect(body.written).toBe(5)
  })

  it('POST /trigger {type:"orders"} 调用 syncOrders 并返回 written', async () => {
    const res = await fetch(`http://localhost:${port}/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'orders' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json() as { written: number }
    expect(body.written).toBe(3)
  })

  it('非法 type 返回 400', async () => {
    const res = await fetch(`http://localhost:${port}/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'bogus' }),
    })
    expect(res.status).toBe(400)
  })

  it('缺少 body 返回 400', async () => {
    const res = await fetch(`http://localhost:${port}/trigger`, { method: 'POST' })
    expect(res.status).toBe(400)
  })
})
