import net from 'node:net'
import tls from 'node:tls'
import type { GetCandlesParams, OkxClientConfig } from './types'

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
 * 无需额外配置。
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

  /**
   * 通过 HTTP CONNECT 代理隧道发送 HTTPS 请求。
   */
  private async requestWithProxy<T>(
    method: string,
    requestPath: string,
    headers: Record<string, string>,
  ): Promise<T> {
    const targetHost = new URL(this.baseUrl).hostname
    const proxy = new URL(this.proxyUrl!)
    const proxyHost = proxy.hostname
    const proxyPort = Number(proxy.port) || 8080

    return new Promise<T>((resolve, reject) => {
      const proxySocket = net.connect(proxyPort, proxyHost)

      const cleanup = () => {
        proxySocket.destroy()
      }

      proxySocket.on('error', (err) => {
        reject(new Error(`代理连接失败: ${err.message}`))
      })

      proxySocket.on('connect', () => {
        // 发送 CONNECT 请求建立隧道
        proxySocket.write(
          `CONNECT ${targetHost}:443 HTTP/1.1\r\nHost: ${targetHost}:443\r\n\r\n`,
        )
      })

      // 收集 CONNECT 响应直到头部结束
      let connectBuf = ''
      const onConnectData = (data: Buffer) => {
        connectBuf += data.toString()
        if (!connectBuf.includes('\r\n\r\n')) return

        proxySocket.removeListener('data', onConnectData)

        const { statusCode } = this.parseRawHttpResponse(connectBuf)
        if (statusCode !== 200) {
          reject(new Error(`代理 CONNECT 失败: HTTP ${statusCode}`))
          cleanup()
          return
        }

        // 隧道建立成功，升级为 TLS
        const tlsSocket = tls.connect({
          socket: proxySocket,
          host: targetHost,
          servername: targetHost,
        })

        tlsSocket.on('error', (err) => {
          reject(new Error(`TLS 握手失败: ${err.message}`))
          cleanup()
        })

        tlsSocket.on('secureConnect', () => {
          // 构造请求
          let rawReq = `${method} ${requestPath} HTTP/1.1\r\n`
          for (const [key, value] of Object.entries(headers)) {
            rawReq += `${key}: ${value}\r\n`
          }
          rawReq += `Host: ${targetHost}\r\n`
          rawReq += 'Connection: close\r\n'
          rawReq += '\r\n'

          tlsSocket.write(rawReq)

          // 累积响应数据
          let responseBuf = ''
          tlsSocket.on('data', (chunk: Buffer) => {
            responseBuf += chunk.toString()
          })

          tlsSocket.on('end', () => {
            try {
              const { statusCode, body } = this.parseRawHttpResponse(responseBuf)
              if (statusCode !== 200) {
                throw new Error(`OKX HTTP error: ${statusCode}`)
              }
              resolve(this.parseOkxResponse<T>(body))
            } catch (err) {
              reject(err)
            } finally {
              cleanup()
            }
          })
        })
      }

      proxySocket.on('data', onConnectData)
    })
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
      throw new Error(`OKX HTTP error: ${res.status} ${res.statusText}`)
    }

    if (body.code !== '0') {
      throw new Error(`OKX API error ${body.code}: ${body.msg}`)
    }

    return body.data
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
