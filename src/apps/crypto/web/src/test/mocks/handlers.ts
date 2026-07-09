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

  http.get('/api/pretrade/templates', () => HttpResponse.json(pretradeTemplates)),
  http.get('/api/pretrade/templates/:id', ({ params }) => {
    const t = pretradeTemplates.find(t => t.id === params.id)
    return t ? HttpResponse.json(t) : new HttpResponse(null, { status: 404 })
  }),
  http.post('/api/pretrade/templates', async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json({ id: 'tmpl-new', ...body as object, created_at: Date.now(), updated_at: Date.now() }, { status: 201 })
  }),
  http.put('/api/pretrade/templates/:id', async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json({ ...body as object, updated_at: Date.now() })
  }),
  http.delete('/api/pretrade/templates/:id', () => new HttpResponse(null, { status: 204 })),
  http.get('/api/pretrade/checks', () => HttpResponse.json(pretradeChecks)),
  http.get('/api/pretrade/checks/:id', ({ params }) => {
    const c = pretradeChecks.find(c => c.id === params.id)
    return c ? HttpResponse.json(c) : new HttpResponse(null, { status: 404 })
  }),
  http.post('/api/pretrade/checks', async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const now = Date.now()
    return HttpResponse.json({
      id: `chk-${now}`,
      template_id: body.template_id,
      instrument_id: body.instrument_id || null,
      template: {},
      answers: body.answers || [],
      status: body.status || 'pending',
      score: body.score,
      note: body.note || '',
      checked_at: now,
      created_at: now,
    } as Record<string, unknown>, { status: 201 })
  }),
  http.put('/api/pretrade/checks/:id', async ({ request, params }) => {
    const body = await request.json() as Record<string, unknown>
    const existing = pretradeChecks.find(c => c.id === params.id)
    if (!existing) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json({
      ...existing,
      ...(body as object),
      checked_at: Date.now(),
      updated_at: Date.now(),
    } as Record<string, unknown>)
  }),
]

const pretradeTemplates = [
  {
    id: 'tmpl-1',
    name: 'BTC 永续开仓检查',
    description: 'BTC 永续合约开仓前的标准检查模版',
    categories: [
      { id: 'funds', label: '资金安全', weight: 30 },
      { id: 'market', label: '市场条件', weight: 25 },
      { id: 'position', label: '持仓检查', weight: 25 },
      { id: 'tech', label: '技术分析', weight: 20 },
    ],
    items: [
      { id: 'c1', type: 'check', title: '资金检查', label: '账户余额充足', weight: 30, description: '账户 USDT 余额是否足够开仓', categoryId: 'funds', required: true },
      { id: 's1', type: 'score', title: '趋势分析', label: '趋势强度评分', weight: 15, description: '多周期趋势一致性评估', categoryId: 'tech', options: [{ label: '强', value: 100 }, { label: '中', value: 60 }, { label: '弱', value: 20 }] },
    ],
    status: [],
    created_at: 1710000000000,
    updated_at: 1710086400000,
  },
]

const pretradeChecks = [
  {
    id: 'chk-1',
    template_id: 'tmpl-1',
    template: { name: 'BTC 永续开仓检查' },
    answers: [
      { item_id: 'c1', type: 'check' as const, label: '账户余额充足', checked: true },
      { item_id: 's1', type: 'score' as const, label: '趋势强度评分', checked: true, score_value: 82 },
    ],
    status: 'passed' as const,
    score: 82,
    checked_at: 1710086400000,
    created_at: 1710086400000,
  },
  {
    id: 'chk-2',
    template_id: 'tmpl-1',
    template: { name: 'BTC 永续开仓检查' },
    answers: [
      { item_id: 'c1', type: 'check' as const, label: '账户余额充足', checked: false },
      { item_id: 's1', type: 'score' as const, label: '趋势强度评分', checked: true, score_value: 30 },
    ],
    status: 'failed' as const,
    score: 30,
    checked_at: 1710000000000,
    created_at: 1710000000000,
  },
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
  pretradeTemplates500: [http.get('/api/pretrade/templates', () => new HttpResponse(null, { status: 500 }))],
  pretradeChecks500: [http.get('/api/pretrade/checks', () => new HttpResponse(null, { status: 500 }))],
  pretradeNotFound: [
    http.get('/api/pretrade/templates/notfound', () => new HttpResponse(null, { status: 404 })),
    http.get('/api/pretrade/checks/notfound', () => new HttpResponse(null, { status: 404 })),
  ],
}
