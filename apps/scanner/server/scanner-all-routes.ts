import { PassThrough } from 'node:stream'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { FastifyInstance } from 'fastify'
import { performScan, performScanStreamed } from './scanner-service'
import type { SSEEmitter } from './scanner-service'
import type { SymbolDescriptor } from '@hon/trading-agents-types'
import type { ScanRuleConfig } from './types'

interface ScanAllRequest {
  source: string
  interval?: string
  from?: number
  to?: number
  rules: ScanRuleConfig[]
}

/**
 * 将 SymbolDescriptor 转为交易对字符串。
 *
 * @param desc - 结构化标的描述符
 * @returns 交易对字符串，如 `'TEST:SYM1'` 或 `'TEST:BTC/USD'`
 */
function descriptorToSymbol(desc: SymbolDescriptor): string {
  return desc.quote
    ? `${desc.exchange}:${desc.base}/${desc.quote}`
    : `${desc.exchange}:${desc.base}`
}

/**
 * 注册全市场扫描路由到 Fastify 实例。
 *
 * 从数据源插件的 `availableSymbols()` 获取全部可用标的，然后依次执行扫描规则。
 * 如果 plugin 为 undefined，POST /api/scan-all 返回 503。
 *
 * @param app - Fastify 实例
 * @param plugin - 可选，已连接的数据源插件
 */
export async function registerScannerAllRoutes(
  app: FastifyInstance,
  plugin?: DataSourcePlugin,
): Promise<void> {
  app.post<{ Body: ScanAllRequest }>('/api/scan-all', async (request, reply) => {
    if (!plugin) {
      return reply.status(503).send({ error: '无可用数据源，请先连接插件' })
    }

    const {
      interval = '1d',
      from = Date.now() - 90 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body as ScanAllRequest

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误: interval 需为字符串, from 和 to 需为数字' })
    }

    try {
      const descriptors = await plugin.availableSymbols()
      const symbols = descriptors.map(descriptorToSymbol)

      const result = await performScan(plugin, { symbols, interval, from, to, rules })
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
    if (!plugin) {
      return reply.status(503).send({ error: '无可用数据源，请先连接插件' })
    }

    const {
      interval = '1d',
      from = Date.now() - 90 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误' })
    }

    reply.code(200)
      .header('Content-Type', 'text/event-stream')
      .header('Cache-Control', 'no-cache')
      .header('Connection', 'keep-alive')

    const descriptors: SymbolDescriptor[] = await plugin.availableSymbols()
    const symbols = descriptors.map(descriptorToSymbol)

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

    performScanStreamed(plugin, { symbols, interval, from, to, rules }, emitter)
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
