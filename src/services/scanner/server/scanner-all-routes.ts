import { PassThrough } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { performScan, performScanStreamed } from './scanner-service'
import type { SSEEmitter } from './scanner-service'
import type { ScanRuleConfig } from './types'
import { getAvailableSymbols } from './orchestrator-client'

interface ScanAllRequest {
  source: string
  interval?: string
  from?: number
  to?: number
  rules: ScanRuleConfig[]
}

/**
 * 注册全市场扫描路由到 Fastify 实例。
 *
 * 通过 ai-orchestrator 的 getAvailableSymbols() 获取全部可用标的，
 * 然后依次执行扫描规则。
 *
 * @param app - Fastify 实例
 */
export async function registerScannerAllRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.post<{ Body: ScanAllRequest }>('/api/scan-all', async (request, reply) => {
    const {
      source,
      interval = '1h',
      from = Date.now() - 7 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误: interval 需为字符串, from 和 to 需为数字' })
    }

    try {
      const       descriptors = await getAvailableSymbols(source.toUpperCase())
      const symbols = descriptors.map(d => d.quote
        ? `${d.exchange}:${d.base}/${d.quote}`
        : `${d.exchange}:${d.base}`,
      )

      const nameMap = new Map(descriptors.map(d => [
        d.quote ? `${d.exchange}:${d.base}/${d.quote}` : `${d.exchange}:${d.base}`,
        d.name ?? d.base,
      ] as const))

      const result = await performScan(undefined, { symbols, interval, from, to, rules, nameMap })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '全市场扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })

  /**
   * 使用 SSE 流式执行全市场扫描。
   *
   * POST /api/scan-all/stream
   * 返回 text/event-stream，每个 symbol 扫描完后推送 progress 事件，
   * 发现匹配时推送 matched 事件。
   */
  app.post<{ Body: ScanAllRequest }>('/api/scan-all/stream', async (request, reply) => {
    const {
      source,
      interval = '1h',
      from = Date.now() - 7 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误' })
    }

    // 先获取可用标的，避免在 SSE 流建立后因获取失败导致 Fastify 默认 500 JSON
    let descriptors: Awaited<ReturnType<typeof getAvailableSymbols>>
    try {
      // PG 表中 exchange 为大写，前端传小写，统一转大写
      descriptors = await getAvailableSymbols(source.toUpperCase())
    } catch (error) {
      const message = error instanceof Error ? error.message : '获取标的信息失败'
      return reply.status(503).send({ error: `数据源不可用: ${message}` })
    }
    const symbols = descriptors.map(d => d.quote
      ? `${d.exchange}:${d.base}/${d.quote}`
      : `${d.exchange}:${d.base}`,
    )

    const nameMap = new Map(descriptors.map(d => [
      d.quote ? `${d.exchange}:${d.base}/${d.quote}` : `${d.exchange}:${d.base}`,
      d.name ?? d.base,
    ] as const))

    reply.code(200)
      .header('Content-Type', 'text/event-stream')
      .header('Cache-Control', 'no-cache')
      .header('Connection', 'keep-alive')

    const stream = new PassThrough()

    const emitter: SSEEmitter = {
      onProgress: (progress) => {
        stream.push(`event: progress\ndata: ${JSON.stringify(progress)}\n\n`)
      },
      onMatched: (symbol) => {
        stream.push(`event: matched\ndata: ${JSON.stringify(symbol)}\n\n`)
      },
    }

    // 客户端断开时静默关闭流，避免写入已关闭的流触发错误
    reply.raw.on('close', () => {
      stream.destroy()
    })

    // 流自身出错时静默处理（如客户端已断开但还有写入）
    stream.on('error', () => {
      stream.destroy()
    })

    performScanStreamed(undefined, { symbols, interval, from, to, rules, nameMap }, emitter)
      .then((matchedCount) => {
        stream.push(`event: complete\ndata: ${JSON.stringify({ matched: matchedCount })}\n\n`)
        stream.push(null)
      })
      .catch((err: Error) => {
        stream.push(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`)
        stream.push(null)
      })

    return reply.send(stream)
  })
}
