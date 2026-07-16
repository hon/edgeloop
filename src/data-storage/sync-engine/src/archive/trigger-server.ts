/**
 * 归档同步触发 HTTP server（ADR-005 的 2D 页面触发路径）。
 *
 * 极简 server，基于 `node:http`（不引 Fastify，保持 sync-engine 依赖精简）。
 * 承接前端 `POST /api/archive-sync/trigger` 经代理转发而来的请求，复用已注入的
 * `ArchiveService` 执行对应归档同步。频率限制由 `ArchiveService` 内部进程级计数器
 * 负责（server 内通过 `setInterval` 每分钟清零）。
 *
 * @example
 * ```ts
 * const server = await startTriggerServer(archiveService, 3100)
 * // POST /trigger { "type": "fills" } → { "written": 5 }
 * ```
 */
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ArchiveService } from './archive-service'
import type { TradingEngineArchiveClient } from './engine-client'

/** 触发请求体。 */
interface TriggerBody {
  type: 'fills' | 'orders'
}

/** 解析请求体 JSON（带大小上限，防滥用）。 */
function readJson(req: import('node:http').IncomingMessage, limit = 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf8')
      if (raw.length > limit) {
        reject(new Error('请求体过大'))
        req.destroy()
      }
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('JSON 解析失败'))
      }
    })
    req.on('error', reject)
  })
}

/** 发送 JSON 响应。 */
function sendJson(res: import('node:http').ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

/**
 * 启动归档同步触发 server。
 *
 * @param service - 已初始化的 `ArchiveService`（server 生命周期内复用，不重复构造）
 * @param client - 已初始化的 `TradingEngineArchiveClient`（每请求复用同一连接）
 * @param port - 监听端口；传 0 由系统分配随机端口（测试用），生产默认从 `ARCHIVE_SYNC_PORT` 读
 * @returns 已监听的 `http.Server` 实例
 */
export function startTriggerServer(service: ArchiveService, client: TradingEngineArchiveClient, port: number): Promise<Server> {
  // 每分钟清零频率限制计数（见 archive-service.ts D4）
  const resetTimer = setInterval(() => service.resetRateLimit(), 60_000)
  // server 关闭时停止定时器，避免泄漏
  resetTimer.unref()

  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/trigger') {
      sendJson(res, 404, { error: '未找到资源' })
      return
    }
    try {
      const body = (await readJson(req)) as Partial<TriggerBody>
      const type = body.type
      if (type !== 'fills' && type !== 'orders') {
        sendJson(res, 400, { error: 'type 必须为 "fills" 或 "orders"' })
        return
      }
      const written = type === 'fills'
        ? await service.syncFills(client)
        : await service.syncOrders(client)
      sendJson(res, 200, { written })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      sendJson(res, 500, { error: msg })
    }
  })

  return new Promise((resolve) => {
    server.listen(port, () => resolve(server))
  })
}

/** 取 server 实际监听端口（随机端口场景）。 */
export function getListeningPort(server: Server): number {
  return (server.address() as AddressInfo).port
}
