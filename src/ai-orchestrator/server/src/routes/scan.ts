import { PassThrough } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { AppError, ErrorCodes } from '@hon/trading-agents/errors'
import { scannerClient } from '../clients/scanner-client'
import type { ScanRequestBody } from '../clients/scanner-client'

/**
 * 注册扫描路由到编排层 Fastify 实例。
 *
 * 路由职责：
 * - POST /api/v1/scan — 同步扫描，symbols 非空时调 Scanner /scan，为空时调 /api/scan-all
 * - POST /api/v1/scan/stream — SSE 流式扫描
 *
 * @param app - Fastify 实例
 */
export async function registerScannerRoutes(app: FastifyInstance): Promise<void> {
  /**
   * 同步扫描。
   *
   * POST /api/v1/scan
   *
   * symbols 非空 → 调 Scanner POST /scan（指定标的）
   * symbols 为空 → 调 Scanner POST /api/scan-all（自动发现全量标的）
   */
  app.post<{ Body: ScanRequestBody }>('/api/v1/scan', async (request, reply) => {
    const { source, symbols, interval, from, to, rules } = request.body

    if (!rules?.length) {
      return reply.status(400).send({
        code: ErrorCodes.SHARED_PARAM_INVALID.code,
        message: '缺少必填字段: rules',
      })
    }

    try {
      // symbols 非空 → 手动指定标的；为空 → 全量自动发现
      const result = symbols?.length
        ? await scannerClient.scan({
            source,
            symbols,
            interval,
            from,
            to,
            rules,
          } as Required<Pick<ScanRequestBody, 'symbols'>> & ScanRequestBody)
        : await scannerClient.scanAll({ source, interval, from, to, rules })

      return reply.send(result)
    } catch (err) {
      if (err instanceof AppError) {
        return reply.status(503).send({ code: err.code, message: err.message })
      }
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `扫描失败: ${message}`,
      })
    }
  })

  /**
   * SSE 流式扫描。
   *
   * POST /api/v1/scan/stream
   *
   * symbols 为空 → 代理 Scanner 的 SSE 流
   * symbols 非空 → 同步扫描后包装为 SSE 事件
   */
  app.post<{ Body: ScanRequestBody }>('/api/v1/scan/stream', async (request, reply) => {
    const { source, symbols, interval, from, to, rules } = request.body

    if (!rules?.length) {
      return reply.status(400).send({
        code: ErrorCodes.SHARED_PARAM_INVALID.code,
        message: '缺少必填字段: rules',
      })
    }

    reply.code(200)
      .header('Content-Type', 'text/event-stream')
      .header('Cache-Control', 'no-cache')
      .header('Connection', 'keep-alive')

    const stream = new PassThrough()

    // 客户端断开时释放资源
    reply.raw.on('close', () => {
      stream.destroy()
    })
    stream.once('error', () => {
      stream.destroy()
    })

    const body = { source, interval, from, to, rules }

    if (symbols?.length) {
      // 指定标的 + 流式：同步扫描后自行包装 SSE（Scanner 无此独立路由）
      scannerClient.scanWithSymbolsStream(
        { source, symbols, interval, from, to, rules } as Required<Pick<ScanRequestBody, 'symbols'>> & ScanRequestBody,
        {
          onProgress: (p) => stream.push(`event: progress\ndata: ${JSON.stringify(p)}\n\n`),
          onMatched: (m) => stream.push(`event: matched\ndata: ${JSON.stringify(m)}\n\n`),
          onComplete: (count) => {
            stream.push(`event: complete\ndata: ${JSON.stringify({ matched: count })}\n\n`)
            stream.push(null)
          },
          onError: (err) => {
            stream.push(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`)
            stream.push(null)
          },
        },
      )
    } else {
      // 全量流式：直接代理 Scanner 的 SSE 流
      scannerClient.scanAllStream(body, {
        onProgress: (p) => stream.push(`event: progress\ndata: ${JSON.stringify(p)}\n\n`),
        onMatched: (m) => stream.push(`event: matched\ndata: ${JSON.stringify(m)}\n\n`),
        onComplete: (count) => {
          stream.push(`event: complete\ndata: ${JSON.stringify({ matched: count })}\n\n`)
          stream.push(null)
        },
        onError: (err) => {
          stream.push(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`)
          stream.push(null)
        },
      })
    }

    return reply.send(stream)
  })
}
