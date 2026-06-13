import net from 'node:net'
import tls from 'node:tls'
import type { GetCandlesParams, OkxClientConfig } from './types'
import { withRetry, type RetryConfig } from '../../http/retry'
import { TokenBucket } from '../../http/rate-limit'
import { HttpError } from '../../http/http-error'

/**
 * 模块加载时的原始全局 fetch，用于判断是否被测试 mock 替换。
 * 仅在用户未提供自定义 fetchFn 且使用原生 fetch 时自动检测代理。
 */
const ORIGINAL_FETCH = globalThis.fetch

/**
 * OKX API 客户端。
 *
 * 封装 OKX REST API 的认证签名与 HTTP 请求，
 * 支持自定义 fetch 以实现代理等网络配置。
 *
 * 当系统配置了 `https_proxy` 或 `http_proxy` 环境变量时，自动使用 HTTP CONNECT 隧道，
 * 且复用同一连接发送所有请求（HTTP keep-alive），避免扫描数百个合约时反复建连导致 ECONNRESET。
 *
 * @see {@link https://www.okx.com/docs-v5/en/#rest-api | OKX REST API 文档}
 */
export class OkxClient {
  private baseUrl: string
  private apiKey: string
  private secretKey: string
  private passphrase: string
  private fetchFn: typeof fetch
  private proxyUrl?: string
  private retryConfig: RetryConfig
  private bucket?: TokenBucket

  /** 持久化的代理 TLS 连接（HTTP keep-alive），多个请求复用同一隧道 */
  private proxyTlsSocket: tls.TLSSocket | null = null
  /** 当前是否正在从 socket 读取响应，防止并发读取 */
  private proxyReading: boolean = false

  /**
   * 创建 OKX 客户端实例。
   *
   * @param config - 客户端配置
   */
  constructor(config: OkxClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://www.okx.com'
    this.apiKey = config.apiKey
    this.secretKey = config.secretKey
    this.passphrase = config.passphrase
    this.fetchFn = config.fetchFn ?? globalThis.fetch
    this.retryConfig = {
      maxRetries: config.maxRetries ?? 3,
      baseDelayMs: config.baseDelayMs,
      maxDelayMs: config.maxDelayMs,
    }
    if (config.rateLimitPerMin) {
      this.bucket = new TokenBucket({ perMinute: config.rateLimitPerMin })
    }

    // 仅在以下情况自动检测代理环境变量：
    // 1. 未显式传入 fetchFn（调用方未自定义网络层）
    // 2. 使用的 fetchFn 是原生全局 fetch（未被测试 mock 替换）
    // 测试环境 = 替换了 globalThis.fetch，不自动启用代理，保证 mock 生效
    const usingDefaultFetch = !config.fetchFn && this.fetchFn === ORIGINAL_FETCH
    this.proxyUrl = usingDefaultFetch
      ? (config.proxyUrl ?? process.env.https_proxy ?? process.env.http_proxy)
      : config.proxyUrl
  }

  /**
   * 生成 OKX API 请求的 HMAC-SHA256 签名。
   *
   * @param timestamp - ISO 8601 时间戳
   * @param method - HTTP 方法（GET / POST）
   * @param requestPath - 请求路径（含查询参数）
   * @param body - 请求体字符串
   * @returns Base64 编码的签名
   */
  private async sign(
    timestamp: string,
    method: string,
    requestPath: string,
    body: string,
  ): Promise<string> {
    const encoder = new TextEncoder()
    const message = timestamp + method + requestPath + body
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(this.secretKey),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
    return btoa(String.fromCharCode(...new Uint8Array(signature)))
  }

  /**
   * 解析 HTTP 响应，提取状态码和 JSON 主体。
   *
   * 支持 `Content-Length` 和 `Transfer-Encoding: chunked` 两种编码方式。
   */
  private parseRawHttpResponse(
    raw: string,
  ): { statusCode: number; body: string } {
    const headerEnd = raw.indexOf('\r\n\r\n')
    if (headerEnd === -1) {
      throw new Error('无效的 HTTP 响应：未找到头部结束符')
    }
    const rawHeaders = raw.substring(0, headerEnd)
    let body = raw.substring(headerEnd + 4)
    const statusLine = rawHeaders.split('\r\n')[0]
    const statusCode = Number.parseInt(statusLine.split(' ')[1] ?? '0', 10)

    // 处理 Transfer-Encoding: chunked
    if (/transfer-encoding:\s*chunked/i.test(rawHeaders)) {
      body = this.decodeChunkedBody(body)
    }

    return { statusCode, body }
  }

  /**
   * 解码 HTTP chunked transfer encoding。
   *
   * @param raw - `\r\n\r\n` 之后的原始数据（含 chunk 编码）
   * @returns 拼接后的完整主体
   */
  private decodeChunkedBody(raw: string): string {
    let result = ''
    let pos = 0

    while (pos < raw.length) {
      // 读取块大小（十六进制），直到换行
      const crlf = raw.indexOf('\r\n', pos)
      if (crlf === -1) break

      const sizeHex = raw.substring(pos, crlf).trim()
      if (sizeHex === '') break

      const chunkSize = Number.parseInt(sizeHex, 16)
      if (Number.isNaN(chunkSize)) break
      // 最后一个块（大小为 0）
      if (chunkSize === 0) break

      // 块数据紧随 \r\n 之后
      const chunkStart = crlf + 2
      const chunkData = raw.substring(chunkStart, chunkStart + chunkSize)
      result += chunkData

      // 跳到下一个块（跳过块数据后的 \r\n）
      pos = chunkStart + chunkSize + 2
    }

    return result
  }

  /**
   * 验证 OKX API 响应码，返回解析后的数据。
   */
  private parseOkxResponse<T>(body: string): T {
    const parsed: { code: string; msg: string; data: T } = JSON.parse(body)
    if (parsed.code !== '0') {
      throw new Error(`OKX API error ${parsed.code}: ${parsed.msg}`)
    }
    return parsed.data
  }

  // ──────────────────────────────────────────────
  //  持久代理隧道（HTTP keep-alive）
  // ──────────────────────────────────────────────

  /**
   * 获取或创建到 OKX 的持久化代理 TLS 连接。
   *
   * 如果已有可用连接则直接复用，否则新建一条 TCP → CONNECT → TLS 链路。
   * TLS 握手失败时自动指数退避重试（1s→2s→4s），应对间歇性代理/VPN 不稳定。
   * 连接建立后长期保留，供多次 HTTP 请求复用，避免扫描数百合约时反复建连。
   */
  private async getOrCreateProxySocket(): Promise<tls.TLSSocket> {
    // 已有连接且未损坏 → 复用
    if (this.proxyTlsSocket && !this.proxyTlsSocket.destroyed) {
      return this.proxyTlsSocket
    }

    const targetHost = new URL(this.baseUrl).hostname
    const proxy = new URL(this.proxyUrl!)
    const proxyHost = proxy.hostname
    const proxyPort = Number(proxy.port) || 8080

    // TLS 握手失败/超时时指数退避重试
    const MAX_RETRIES = 3
    const RETRY_DELAY = 2000
    const attemptLog: string[] = []

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const tlsSocket = await this.establishProxyTunnel(
          proxyHost, proxyPort, targetHost,
        )

        // 持久连接上发生错误或关闭时自动清空引用，下次调用自动重连
        tlsSocket.on('error', () => {
          this.proxyTlsSocket = null
        })
        tlsSocket.on('close', () => {
          this.proxyTlsSocket = null
        })

        this.proxyTlsSocket = tlsSocket
        return tlsSocket
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error)
        attemptLog.push(`第${attempt + 1}次尝试: ${errMsg}`)
        console.error(`[OkxClient] 代理连接第${attempt + 1}次尝试失败: ${errMsg}`)

        // 判断是否为可重试的网络错误（TLS 握手/代理连接失败）
        const isRetryable = error instanceof Error
          && (/TLS 握手(失败|超时)/.test(error.message) || /代理连接失败/.test(error.message))

        if (isRetryable && attempt < MAX_RETRIES) {
          const delay = RETRY_DELAY * Math.pow(2, attempt)
          await new Promise((r) => setTimeout(r, delay))
          continue
        }

        // 非可重试错误（如 CONNECT 被代理拒绝）→ 立即抛出，不重试
        if (!isRetryable) {
          throw error
        }
        // 可重试错误但已达最大重试次数 → 跳出循环，走下面的详细汇总
      }
    }

    throw new Error(`代理 TLS 连接重试耗尽（${attemptLog.join('; ')}）`)
  }

  /**
   * TLS 握手超时（毫秒）。代理隧道场景下 TLS 握手可能需要 5-15 秒。
   */
  private static readonly TLS_HANDSHAKE_TIMEOUT = 30_000

  /**
   * 建立一条完整的代理隧道：TCP → CONNECT → TLS。
   *
   * 带 TLS 握手超时保护，避免代理/VPN 不稳定时连接挂起过久。
   */
  private establishProxyTunnel(
    proxyHost: string,
    proxyPort: number,
    targetHost: string,
  ): Promise<tls.TLSSocket> {
    return new Promise<tls.TLSSocket>((resolve, reject) => {
      const proxySocket = net.connect(proxyPort, proxyHost)
      let settled = false

      const cleanup = () => {
        settled = true
        proxySocket.removeAllListeners()
        proxySocket.destroy()
      }

      proxySocket.on('error', (err) => {
        if (settled) return
        clearTimeout(connectTimeout)
        cleanup()
        reject(new Error(`代理连接失败: ${err.message}`))
      })

      proxySocket.on('connect', () => {
        proxySocket.write(
          `CONNECT ${targetHost}:443 HTTP/1.1\r\nHost: ${targetHost}:443\r\n\r\n`,
        )
      })

      let connectBuf = ''

      // CONNECT 响应超时：代理连接成功但代理不响应 CONNECT 请求
      const connectTimeout = setTimeout(() => {
        if (settled) return
        cleanup()
        reject(new Error('代理 CONNECT 请求超时'))
      }, OkxClient.TLS_HANDSHAKE_TIMEOUT)

      const onConnectData = (data: Buffer) => {
        connectBuf += data.toString()
        if (!connectBuf.includes('\r\n\r\n')) return
        clearTimeout(connectTimeout)
        proxySocket.removeListener('data', onConnectData)

        if (settled) return

        const { statusCode } = this.parseRawHttpResponse(connectBuf)
        if (statusCode !== 200) {
          cleanup()
          reject(new Error(`代理 CONNECT 失败: HTTP ${statusCode}`))
          return
        }

        const tlsSock = tls.connect({
          socket: proxySocket,
          host: targetHost,
          servername: targetHost,
        })
        let tlsSettled = false

        // TLS 握手超时保护
        const tlsTimeout = setTimeout(() => {
          if (tlsSettled) return
          tlsSettled = true
          cleanup()
          reject(new Error('TLS 握手超时'))
        }, OkxClient.TLS_HANDSHAKE_TIMEOUT)

        tlsSock.on('error', (err) => {
          if (tlsSettled) return
          tlsSettled = true
          clearTimeout(tlsTimeout)
          cleanup()
          reject(new Error(`TLS 握手失败: ${err.message}`))
        })

        tlsSock.on('secureConnect', () => {
          if (tlsSettled) return
          tlsSettled = true
          clearTimeout(tlsTimeout)
          resolve(tlsSock)
        })
      }
      proxySocket.on('data', onConnectData)
    })
  }

  /**
   * 从持久 TLS socket 中读取一条完整的 HTTP 响应（通过 Content-Length 判定边界）。
   *
   * 不会触发 `close` 或 `end` 事件，socket 保持打开以供下一条请求复用。
   *
   * @param socket - 持久 TLS socket
   * @returns 解析后的状态码和响应体
   */
  private readNextResponse(
    socket: tls.TLSSocket,
    timeoutMs = 15_000,
  ): Promise<{ statusCode: number; headers: Record<string, string>; body: string }> {
    if (this.proxyReading) {
      return Promise.reject(new Error('上一个请求尚未读取完成'))
    }
    this.proxyReading = true

    return new Promise((resolve, reject) => {
      let buffer = ''

      const readTimeout = setTimeout(() => {
        cleanup()
        this.proxyReading = false
        this.proxyTlsSocket = null // 超时 = 连接可能损坏
        reject(new Error('读取响应超时'))
      }, timeoutMs)

      const onData = (chunk: Buffer) => {
        buffer += chunk.toString()

        // 尝试从 buffer 中提取一条完整响应
        const result = this.tryExtractOneResponse(buffer)
        if (result === null) return // 数据还不够，继续等待

        clearTimeout(readTimeout)
        cleanup()
        this.proxyReading = false
        resolve(result)
      }

      const onError = (err: Error) => {
        clearTimeout(readTimeout)
        cleanup()
        this.proxyReading = false
        this.proxyTlsSocket = null // 连接损坏，下次自动重连
        reject(new Error(`TLS 连接错误: ${err.message}`))
      }

      const onClose = () => {
        clearTimeout(readTimeout)
        cleanup()
        this.proxyReading = false
        this.proxyTlsSocket = null
        reject(new Error('TLS 连接已关闭'))
      }

      const cleanup = () => {
        socket.removeListener('data', onData)
        socket.removeListener('error', onError)
        socket.removeListener('close', onClose)
      }

      socket.on('data', onData)
      socket.on('error', onError)
      socket.on('close', onClose)
    })
  }

  /**
   * 尝试从累积的 buffer 中提取一条完整 HTTP 响应。
   *
   * 通过 `Content-Length` 头部确定响应体边界，确保不会将下一条响应切进来。
   *
   * @returns 解析后的响应，或 `null`（数据尚不完整）
   */
  private tryExtractOneResponse(
    buffer: string,
  ): { statusCode: number; headers: Record<string, string>; body: string } | null {
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd === -1) return null // 头还没收全

    const rawHeaders = buffer.substring(0, headerEnd)
    const headerLines = rawHeaders.split('\r\n')
    const statusLine = headerLines[0]
    const statusCode = Number.parseInt(statusLine.split(' ')[1] ?? '0', 10)

    // 解析响应头（小写 key），用于 Retry-After 等弹性处理
    const headers: Record<string, string> = {}
    for (const line of headerLines.slice(1)) {
      const sep = line.indexOf(':')
      if (sep > 0) {
        headers[line.substring(0, sep).trim().toLowerCase()] = line.substring(sep + 1).trim()
      }
    }

    const bodyStart = headerEnd + 4

    // 优先用 Content-Length（OKX API 响应该字段齐全）
    const clMatch = rawHeaders.match(/content-length:\s*(\d+)/i)
    if (clMatch) {
      const contentLength = Number.parseInt(clMatch[1], 10)
      const totalLength = bodyStart + contentLength
      if (buffer.length < totalLength) return null // 主体还没收全

      return {
        statusCode,
        headers,
        body: buffer.substring(bodyStart, totalLength),
      }
    }

    // 兜底：Transfer-Encoding: chunked
    if (/transfer-encoding:\s*chunked/i.test(rawHeaders)) {
      const body = buffer.substring(bodyStart)
      const bodyEnd = body.indexOf('0\r\n\r\n')
      if (bodyEnd === -1) return null

      return {
        statusCode,
        headers,
        body: this.decodeChunkedBody(body.substring(0, bodyEnd + 5)),
      }
    }

    // 特殊 case：既无 Content-Length 也无 Transfer-Encoding
    // 可能为 429 限流响应或空 body，将剩余数据作为 body 返回
    console.warn(`[OkxClient] 响应缺少 Content-Length 和 Transfer-Encoding (HTTP ${statusCode}), 尝试按剩余数据解析`)
    const rest = buffer.substring(bodyStart)
    if (rest.length === 0) {
      // 无 body → 构造模拟空 JSON，由 parseOkxResponse 处理
      return { statusCode, headers, body: '{"code":"0","msg":"","data":[]}' }
    }
    return { statusCode, headers, body: rest }
  }

  /**
   * 关闭持久化代理连接（如有）。
   */
  close(): void {
    if (this.proxyTlsSocket && !this.proxyTlsSocket.destroyed) {
      this.proxyTlsSocket.destroy()
    }
    this.proxyTlsSocket = null
  }

  /**
   * 通过 HTTP CONNECT 代理隧道发送 HTTPS 请求（复用持久连接）。
   *
   * 首次调用时建立代理隧道 + TLS 连接，后续调用复用同一连接，
   * 使用 HTTP keep-alive 避免反复建连。
   */
  private async requestWithProxy<T>(
    method: string,
    requestPath: string,
    headers: Record<string, string>,
  ): Promise<T> {
    const targetHost = new URL(this.baseUrl).hostname
    const socket = await this.getOrCreateProxySocket()

    // 构造 HTTP 请求（使用 keep-alive）
    let rawReq = `${method} ${requestPath} HTTP/1.1\r\n`
    for (const [key, value] of Object.entries(headers)) {
      rawReq += `${key}: ${value}\r\n`
    }
    rawReq += `Host: ${targetHost}\r\n`
    rawReq += 'Connection: keep-alive\r\n'
    rawReq += '\r\n'

    socket.write(rawReq)

    // 读取一条完整响应（socket 保持打开）
    const { statusCode, headers: resHeaders, body } = await this.readNextResponse(socket)

    if (statusCode !== 200) {
      throw new HttpError(
        `OKX HTTP error: ${statusCode}`,
        statusCode,
        resHeaders,
      )
    }

    return this.parseOkxResponse<T>(body)
  }

  /**
   * 发送带认证的 HTTP 请求。
   *
   * 当配置了代理时，自动通过 HTTP CONNECT 隧道发送请求；
   * 否则使用默认的 `fetch`。
   *
   * @param method - HTTP 方法
   * @param path - API 路径
   * @param queryParams - 查询参数
   * @returns 解析后的 API 响应数据
   * @throws HTTP 错误或 API 业务错误
   */
  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    queryParams?: Record<string, string | number | undefined>,
  ): Promise<T> {
    return withRetry(async () => {
      // 限速：消费令牌（重试也会再次消费）
      if (this.bucket) await this.bucket.consume()

      let requestPath = path
      if (queryParams) {
        const params = new URLSearchParams()
        for (const [key, value] of Object.entries(queryParams)) {
          if (value !== undefined) params.set(key, String(value))
        }
        const qs = params.toString()
        if (qs) requestPath += `?${qs}`
      }

      const timestamp = new Date().toISOString()
      const sign = await this.sign(timestamp, method, requestPath, '')

      const headers: Record<string, string> = {
        'OK-ACCESS-KEY': this.apiKey,
        'OK-ACCESS-SIGN': sign,
        'OK-ACCESS-TIMESTAMP': timestamp,
        'OK-ACCESS-PASSPHRASE': this.passphrase,
        'Content-Type': 'application/json',
      }

      // 有代理时走 CONNECT 隧道（解决 Node.js fetch 不支持 https_proxy 环境变量的问题）
      if (this.proxyUrl) {
        return this.requestWithProxy<T>(method, requestPath, headers)
      }

      const url = `${this.baseUrl}${requestPath}`
      const res = await this.fetchFn(url, { method, headers })
      const body = (await res.json()) as { code: string; msg: string; data: T }

      if (!res.ok) {
        throw new HttpError(
          `OKX HTTP error: ${res.status} ${res.statusText}`,
          res.status,
          {},
        )
      }

      if (body.code !== '0') {
        throw new Error(`OKX API error ${body.code}: ${body.msg}`)
      }

      return body.data
    }, this.retryConfig)
  }

  /**
   * 获取 K 线数据。
   *
   * @param params - 查询参数
   * @returns 原始 K 线字符串数组
   */
  async getCandles(params: GetCandlesParams): Promise<string[][]> {
    return this.request<string[][]>('GET', '/api/v5/market/candles', {
      instId: params.instId,
      bar: params.bar,
      after: params.after,
      before: params.before,
      limit: params.limit,
    })
  }

  /**
   * 获取可交易合约列表。
   *
   * @returns 合约信息列表（含 instId、基础币种、计价币种、合约类型）
   */
  async getInstruments(): Promise<
    Array<{ instId: string; baseCcy: string; quoteCcy: string; instType: string }>
  > {
    return this.request('GET', '/api/v5/public/instruments', {
      instType: 'SWAP',
    })
  }
}
