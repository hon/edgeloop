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
          symbol: 'ALPACA:BTC/USD',
          name: 'BTC/USD',
          interval: '1d',
          evidence: { [body.rules[0].type]: '触发信号' },
        },
      ],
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
}
