#!/usr/bin/env node

import { config as dotenv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import net from 'node:net'
import tls from 'node:tls'
import { SyncManager } from './sync-manager'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter } from './sink/db-writer'
import { loadConfig } from './config'
import { OkxSource } from './source/okx-source'
import { TickFlowSource } from './source/tickflow-source'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = resolve(__dirname, '../../..')
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync')
const DB_PATH = resolve(SYNC_DATA_DIR, 'kline.db')
const STATE_PATH = resolve(SYNC_DATA_DIR, 'sync.state')
const CONFIG_PATH = resolve(SYNC_DATA_DIR, 'sync.config.json')

// 加载 .env（项目根目录）
dotenv({ path: resolve(PROJECT_ROOT, '.env') })

/**
 * 创建一个通过 HTTP CONNECT 代理发送请求的 fetch 函数。
 *
 * 每次调用都新建一条 TCP → CONNECT → TLS 链路（不是持久连接），
 * 避免 OkxClient 内置 keep-alive 代理实现在 Lantern 等代理下 TLS 握手超时的问题。
 */
function createProxyFetch(proxyUrl: string): typeof fetch {
  const proxy = new URL(proxyUrl)
  const proxyHost = proxy.hostname
  const proxyPort = Number(proxy.port) || 8080

  return async function proxyFetch(
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(urlStr)
    const method = init?.method ?? 'GET'
    const headers = init?.headers as Record<string, string> | undefined

    // 将 Body 读为 ArrayBuffer 以支持 POST
    let body: ArrayBuffer | undefined
    if (init?.body) {
      if (init.body instanceof ArrayBuffer) {
        body = init.body
      } else if (typeof init.body === 'string') {
        body = new TextEncoder().encode(init.body).buffer
      } else {
        throw new Error('不支持的 body 类型')
      }
    }

    // 如果初始连接失败，最多重试 2 次
    let lastErr: Error | undefined
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await doProxyFetch(url, method, headers, body, proxyHost, proxyPort)
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err))
        if (attempt < 2) {
          await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
        }
      }
    }
    throw lastErr ?? new Error('代理请求失败')
  }
}

/**
 * 执行单次代理请求：TCP → CONNECT → TLS → HTTP。
 */
async function doProxyFetch(
  url: URL,
  method: string,
  headers: Record<string, string> | undefined,
  body: ArrayBuffer | undefined,
  proxyHost: string,
  proxyPort: number,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const targetHost = url.hostname
    let settled = false

    const cleanup = () => {
      settled = true
    }

    // 1. TCP 连接到代理
    const socket = net.connect(proxyPort, proxyHost)
    const connectTimeout = setTimeout(() => {
      if (settled) return
      cleanup()
      socket.destroy()
      reject(new Error('代理连接超时'))
    }, 10_000)

    socket.on('error', (err) => {
      if (settled) return
      cleanup()
      clearTimeout(connectTimeout)
      reject(new Error(`代理连接失败: ${err.message}`))
    })

    // 2. 收到 CONNECT 响应后建立 TLS
    let connectBuf = ''
    socket.on('data', (data) => {
      if (settled) return
      connectBuf += data.toString()
      if (!connectBuf.includes('\r\n\r\n')) return

      clearTimeout(connectTimeout)
      const statusLine = connectBuf.split('\r\n')[0]
      const statusCode = Number.parseInt(statusLine.split(' ')[1] ?? '0', 10)
      if (statusCode !== 200) {
        cleanup()
        socket.destroy()
        reject(new Error(`代理 CONNECT 失败: HTTP ${statusCode}`))
        return
      }

      // CONNECT 成功 → 升级到 TLS
      const tlsSocket = tls.connect({
        socket,
        host: targetHost,
        servername: targetHost,
      })

      const tlsTimeout = setTimeout(() => {
        if (settled) return
        cleanup()
        tlsSocket.destroy()
        reject(new Error('TLS 握手超时'))
      }, 20_000)

      tlsSocket.on('error', (err) => {
        if (settled) return
        cleanup()
        clearTimeout(tlsTimeout)
        reject(new Error(`TLS 握手失败: ${err.message}`))
      })

      tlsSocket.on('secureConnect', () => {
        if (settled) return
        clearTimeout(tlsTimeout)

        // 3. 发送 HTTP 请求
        const path = url.pathname + url.search
        let req = `${method} ${path} HTTP/1.1\r\n`
        req += `Host: ${targetHost}\r\n`
        if (headers) {
          for (const [k, v] of Object.entries(headers)) {
            req += `${k}: ${v}\r\n`
          }
        }
        req += 'Connection: close\r\n'
        req += '\r\n'

        if (body) {
          tlsSocket.write(Buffer.concat([Buffer.from(req), Buffer.from(body)]))
        } else {
          tlsSocket.write(req)
        }

        // 4. 读取响应
        let responseBuf = ''
        tlsSocket.on('data', (chunk) => {
          responseBuf += chunk.toString()
        })

        tlsSocket.on('end', () => {
          // 解析 HTTP 响应
          const headerEnd = responseBuf.indexOf('\r\n\r\n')
          if (headerEnd === -1) {
            reject(new Error('无效的 HTTP 响应'))
            return
          }

          const rawHeaders = responseBuf.substring(0, headerEnd)
          const statusLine2 = rawHeaders.split('\r\n')[0]
          const statusCode2 = Number.parseInt(statusLine2.split(' ')[1] ?? '0', 10)
          const bodyStart = headerEnd + 4

          // 确定响应体长度
          const clMatch = rawHeaders.match(/content-length:\s*(\d+)/i)
          let responseBody: string
          if (clMatch) {
            const contentLength = Number.parseInt(clMatch[1], 10)
            responseBody = responseBuf.substring(bodyStart, bodyStart + contentLength)
          } else if (/transfer-encoding:\s*chunked/i.test(rawHeaders)) {
            // 简化的 chunked 解码（仅解析第一个 chunk）
            const chunkBody = responseBuf.substring(bodyStart)
            const crlf = chunkBody.indexOf('\r\n')
            if (crlf === -1) {
              reject(new Error('无法解析 chunked 响应'))
              return
            }
            const chunkSize = Number.parseInt(chunkBody.substring(0, crlf), 16)
            responseBody = chunkBody.substring(crlf + 2, crlf + 2 + chunkSize)
          } else {
            responseBody = responseBuf.substring(bodyStart)
          }

          const responseHeaders = new Headers()
          for (const line of rawHeaders.split('\r\n').slice(1)) {
            const sep = line.indexOf(':')
            if (sep > 0) {
              responseHeaders.set(line.substring(0, sep).trim(), line.substring(sep + 1).trim())
            }
          }

          resolve(new Response(responseBody, {
            status: statusCode2,
            statusText: statusLine2.split(' ').slice(2).join(' '),
            headers: responseHeaders,
          }))
        })

        tlsSocket.on('error', (err) => {
          reject(new Error(`TLS 连接错误: ${err.message}`))
        })
      })
    })
  })
}

/** 获取可用的代理 URL */
function getProxyUrl(): string | undefined {
  return process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY
}

const proxyUrl = getProxyUrl()
if (proxyUrl) {
  console.log(`[CLI] 使用代理: ${proxyUrl}`)
}

// 注册内置 Source，从环境变量读取 API 凭证
SyncManager.registerSource('OKX', () => new OkxSource({
  apiKey: process.env.OKX_API_KEY,
  secretKey: process.env.OKX_SECRET_KEY,
  passphrase: process.env.OKX_PASSPHRASE,
  fetchFn: proxyUrl ? createProxyFetch(proxyUrl) : undefined,
}))
SyncManager.registerSource('TICKFLOW', () => new TickFlowSource({
  apiKey: process.env.TICKFLOW_API_KEY,
}))

interface CliArgs {
  command: 'sync' | 'status' | 'auto'
  exchange?: string
  interval?: string
  symbols?: string[]
  full?: boolean
}

function parseArgs(): CliArgs {
  const args: CliArgs = { command: 'sync' }
  for (let i = 2; i < process.argv.length; i++) {
    switch (process.argv[i]) {
      case '--status':
        args.command = 'status'
        break
      case '--exchange':
        args.exchange = process.argv[++i]
        break
      case '--interval':
        args.interval = process.argv[++i]
        break
      case '--symbol':
        if (!args.symbols) args.symbols = []
        args.symbols.push(process.argv[++i])
        break
      case '--auto':
        args.command = 'auto'
        break
      case '--full':
        args.full = true
        break
    }
  }
  return args
}

async function main(): Promise<void> {
  const args = parseArgs()

  if (args.command === 'status') {
    const statePath = STATE_PATH
    if (!existsSync(statePath)) {
      console.log('暂无同步记录')
      return
    }
    const state = new SyncStateManager(statePath)
    console.log(JSON.stringify(state, null, 2))
    return
  }

  // --- 自动同步 ---
  if (args.command === 'auto') {
    if (!existsSync(CONFIG_PATH)) {
      console.error(`配置文件不存在: ${CONFIG_PATH}`)
      process.exit(1)
    }
    const config = loadConfig(CONFIG_PATH)
    const state = new SyncStateManager(STATE_PATH)
    const db = new DuckDBWriter(DB_PATH)

    try {
      await db.initialize()
      const manager = new SyncManager(config, state, db)
      const reports = await manager.runAuto(args.exchange, args.symbols)

      for (const report of reports) {
        console.log(`[${report.exchange}] 同步完成:`)
        console.log(`  标的数: ${report.symbolCount}`)
        console.log(`  插入行数: ${report.totalRowsInserted}`)
        console.log(`  耗时: ${report.totalDurationMs}ms`)
        if (report.errors.length > 0) {
          console.log(`  错误: ${report.errors.length} 个`)
          for (const e of report.errors) {
            console.log(`    ${e.symbol}/${e.interval}: ${e.error}`)
          }
        }
      }
    } finally {
      db.close()
      state.save()
    }
    return
  }

  // 原有的 sync 命令
  if (!existsSync(CONFIG_PATH)) {
    console.error(`配置文件不存在: ${CONFIG_PATH}`)
    console.error('请先创建 data/market-data-sync/sync.config.json')
    process.exit(1)
  }

  const config = loadConfig(CONFIG_PATH)
  const state = new SyncStateManager(STATE_PATH)
  const db = new DuckDBWriter(DB_PATH)

  try {
    await db.initialize()
    const manager = new SyncManager(config, state, db)
    const reports = await manager.run(args.exchange, args.interval, args.symbols, args.full)

    for (const report of reports) {
      console.log(`[${report.exchange}] 同步完成:`)
      console.log(`  标的数: ${report.symbolCount}`)
      console.log(`  插入行数: ${report.totalRowsInserted}`)
      console.log(`  耗时: ${report.totalDurationMs}ms`)
      if (report.errors.length > 0) {
        console.log(`  错误: ${report.errors.length} 个`)
        for (const e of report.errors) {
          console.log(`    ${e.symbol}/${e.interval}: ${e.error}`)
        }
      }
    }
  } finally {
    db.close()
    state.save()
  }
}

main().catch(err => {
  console.error('同步失败:', err)
  process.exit(1)
})
