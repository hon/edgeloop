import { config } from 'dotenv'
config({ path: '../../../.env' })
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import fastifyHttpProxy from '@fastify/http-proxy'
import { registerScannerRoutes } from './scanner-routes'
import { registerScannerAllRoutes } from './scanner-all-routes'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'

const PORT = Number(process.env.SCANNER_PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  // 初始化 OpenTelemetry（幂等，多次调用安全）
  initialize({
    serviceName: 'scanner',
    systemMetrics: process.env.TELEMETRY_SYSTEM_METRICS === 'true',
  })

  const app = Fastify({ logger: true })

  // 注册遥测钩子（自动 Span、x-trace-id、/metrics 端点）
  setupTelemetry(app)

  // CORS — 允许 Vite 开发服务器跨域直连
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*')
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
    reply.header('Access-Control-Allow-Headers', 'Content-Type')
    if (request.method === 'OPTIONS') {
      return reply.status(204).send()
    }
  })

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 元数据路由优先注册
  await registerScannerMetadataRoutes(app)

  await registerScannerRoutes(app)
  await registerScannerAllRoutes(app)

  // 反代 pretrade/instruments API → trading 服务（:3003）
  // ponytail: 硬编码 upstream，后续可改为配置项
  await app.register(fastifyHttpProxy, {
    prefix: '/api/pretrade',
    upstream: 'http://localhost:3003',
    rewritePrefix: '/api/pretrade',
    httpMethods: ['GET', 'POST', 'PUT', 'DELETE'],
  })
  await app.register(fastifyHttpProxy, {
    prefix: '/api/instruments',
    upstream: 'http://localhost:3003',
    rewritePrefix: '/api/instruments',
    httpMethods: ['GET'],
  })

  // 挂载前端静态文件（非阻塞，目录不存在则仅 API 模式运行）
  const scriptDir = typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url))
  const publicDir = path.resolve(scriptDir, '../../../apps/crypto/dist-public')
  try {
    await app.register(fastifyStatic, {
      root: publicDir,
      prefix: '/',
      wildcard: true,
    })
    // SPA fallback: 未匹配静态文件的路由返回 index.html
    app.setNotFoundHandler(async (_request, reply) => {
      await reply.sendFile('index.html')
    })
    app.log.info(`✓ 前端静态文件已挂载: ${publicDir}`)
  } catch {
    app.log.info('前端静态文件目录不存在，仅 API 模式运行')
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Scanner service listening on ${HOST}:${PORT}`)
    app.log.info(`POST /scan → delegates to Strategy Runner at ${process.env.RUNNER_URL || 'http://localhost:3001'}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
