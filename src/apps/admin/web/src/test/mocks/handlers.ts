import { http, HttpResponse } from 'msw'

/**
 * Admin API Mock Service Worker 请求处理器。
 */
export const handlers = [
  // 同步状态总览
  http.get('/api/v1/admin/sync/status', () => {
    return HttpResponse.json({
      exchanges: [
        {
          exchange: 'OKX',
          symbolCount: 10,
          intervalCount: 3,
          totalRows: 5000,
          lastSyncTime: '2026-06-14T10:00:00.000Z',
          lastDataTime: 1718000000000,
          intervals: [
            { interval: '1h', symbolCount: 10, totalRows: 2000, lastSyncTime: '2026-06-14T09:00:00Z', lastTimestamp: 1718000000000, estimatedMissingBars: 0 },
            { interval: '1D', symbolCount: 10, totalRows: 3000, lastSyncTime: '2026-06-13T00:00:00Z', lastTimestamp: 1717900000000, estimatedMissingBars: 2 },
            { interval: '3m', symbolCount: 5, totalRows: 500, lastSyncTime: '2026-06-14T10:00:00Z', lastTimestamp: 1718000000000, estimatedMissingBars: 0 },
          ],
          configuredIntervals: ['3m', '1h', '4h', '1D'],
        },
      ],
      lastUpdated: '2026-06-14T10:00:00.000Z',
    })
  }),

  // 单交易所状态
  http.get('/api/v1/admin/sync/status/:exchange', ({ params }) => {
    const { exchange } = params
    return HttpResponse.json({
      exchange,
      intervals: [
        { interval: '1h', symbolCount: 10, totalRows: 2000, lastSyncTime: '2026-06-14T09:00:00Z', lastTimestamp: 1718000000000, estimatedMissingBars: 0 },
        { interval: '1D', symbolCount: 10, totalRows: 3000, lastSyncTime: '2026-06-13T00:00:00Z', lastTimestamp: 1717900000000, estimatedMissingBars: 2 },
      ],
    })
  }),

  // 数据源列表
  http.get('/api/v1/admin/sync/sources', () => {
    return HttpResponse.json({ sources: ['OKX', 'TICKFLOW', 'PYTDX'] })
  }),

  // 健康检查
  http.get('/api/v1/admin/sync/health', () => {
    return HttpResponse.json({ status: 'ok', database: 'connected', backend: 'postgresql', config: 'readable' })
  }),

  // 同步配置读取
  http.get('/api/v1/admin/sync/config', () => {
    return HttpResponse.json({
      exchanges: {
        OKX: { enabled: true, intervals: ['1h', '1D'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } },
      },
    })
  }),

  // 同步配置更新
  http.put('/api/v1/admin/sync/config', () => {
    return HttpResponse.json({ status: 'ok', path: 'data/market-data-sync/sync.config.json' })
  }),

  // 日志文件列表
  http.get('/api/v1/admin/sync/logs', () => {
    return HttpResponse.json({
      logs: [
        { filename: 'sync-OKX-2026-06-14-full.log', sizeBytes: 10240, modifiedAt: '2026-06-14T10:00:00Z' },
      ],
    })
  }),

  // 同步记录列表
  http.get('/api/v1/admin/sync/records', () => {
    return HttpResponse.json({
      records: [
        {
          id: 'session_test_1',
          userId: null,
          params: { exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] },
          state: 'paused',
          startedAt: Date.now() - 60000,
          updatedAt: Date.now() - 10000,
          progress: { totalRows: 500, durationMs: 12000 },
        },
      ],
      lastUpdated: new Date().toISOString(),
    })
  }),

  // 退出登录（无状态 JWT，返回 204）
  http.post('/auth/logout', () => new HttpResponse(null, { status: 204 })),
]
