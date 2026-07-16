import { describe, it, expect, beforeEach, vi } from 'vitest'
import { triggerArchiveSync } from './archive-sync'

describe('triggerArchiveSync', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('首次触发 fills 发起 POST 请求', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    triggerArchiveSync('fills')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, opts] = fetchMock.mock.calls[0]!
    expect(url).toBe('/api/archive-sync/trigger')
    expect(opts.method).toBe('POST')
    expect(JSON.parse(opts.body)).toEqual({ type: 'fills' })
  })

  it('同 session 重复触发同类型只发一次', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    triggerArchiveSync('orders')
    triggerArchiveSync('orders')

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('fills 与 orders 独立计数，各触发一次', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    triggerArchiveSync('fills')
    triggerArchiveSync('orders')

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('请求失败静默忽略，不抛错', () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'))
    vi.stubGlobal('fetch', fetchMock)

    expect(() => triggerArchiveSync('fills')).not.toThrow()
  })
})
