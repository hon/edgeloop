import { http, HttpResponse } from 'msw'

const ruleMetas = [
  { id: 'rsi', name: 'RSI', description: '相对强弱指标' },
  { id: 'macd', name: 'MACD', description: '指数平滑异同平均' },
  { id: 'bollinger', name: '布林带', description: '布林带指标' },
]

export const handlers = [
  http.get('/api/rules', () => {
    return HttpResponse.json(ruleMetas)
  }),

  http.post('/api/scan-all', async ({ request }) => {
    const body = (await request.json()) as {
      source: string
      rules: Array<{ type: string }>
    }
    return HttpResponse.json({
      matched: [
        {
          symbol: 'OKX:BTC-USDT-SWAP',
          name: 'BTC/USDT',
          interval: '1D',
          evidence: { [body.rules[0].type]: '触发信号' },
        },
      ],
    })
  }),

  http.post('/api/scan-all/stream', async () => {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode('event: progress\ndata: {"scanned":1,"total":1,"matched":1,"percent":100}\n\n'))
        await new Promise((r) => setTimeout(r, 0))
        controller.enqueue(encoder.encode('event: matched\ndata: {"symbol":"OKX:BTC-USDT-SWAP","name":"BTC/USDT","interval":"1D","evidence":{"rsi":"触发信号"}}\n\n'))
        await new Promise((r) => setTimeout(r, 0))
        controller.enqueue(encoder.encode('event: complete\ndata: {"matched":1}\n\n'))
        controller.close()
      },
    })
    return new HttpResponse(stream, {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }),
]

export const errorHandlers = {
  rules500: [http.get('/api/rules', () => new HttpResponse(null, { status: 500 }))],
  scan500: [
    http.post('/api/scan-all', () => new HttpResponse(null, { status: 500 })),
  ],
  emptyScan: [
    http.post('/api/scan-all', () => HttpResponse.json({ matched: [] })),
  ],
  networkError: [
    http.get('/api/rules', () => HttpResponse.error()),
    http.post('/api/scan-all', () => HttpResponse.error()),
  ],
  scanStream500: [
    http.post('/api/scan-all/stream', () => new HttpResponse(null, { status: 500 })),
  ],
  emptyScanStream: [
    http.post('/api/scan-all/stream', () => {
      const body = [
        'event: progress',
        'data: {"scanned":1,"total":1,"matched":0,"percent":100}',
        '',
        'event: complete',
        'data: {"matched":0}',
        '',
      ].join('\n')
      return new HttpResponse(body, { headers: { 'Content-Type': 'text/event-stream' } })
    }),
  ],
}
