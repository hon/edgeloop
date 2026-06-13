import net from 'node:net'
import tls from 'node:tls'

/**
 * 创建一个通过 HTTP CONNECT 代理发送请求的 fetch 函数。
 *
 * 每次调用都新建一条 TCP → CONNECT → TLS 链路（不是持久连接），
 * 避免 OkxClient 内置 keep-alive 代理实现在 Lantern 等代理下 TLS 握手超时的问题。
 *
 * @param proxyUrl - 代理地址，如 `'http://127.0.0.1:8080'`
 * @returns 代理 fetch 函数
 */
export function createProxyFetch(proxyUrl: string): typeof fetch {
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
    const chunkBody = responseBuf.substring(bodyStart)
    let decoded = ''
    let pos = 0
    while (pos < chunkBody.length) {
      const crlf = chunkBody.indexOf('\r\n', pos)
      if (crlf === -1) break
      const chunkSize = Number.parseInt(chunkBody.substring(pos, crlf), 16)
      if (chunkSize === 0) break // 结束块
      decoded += chunkBody.substring(crlf + 2, crlf + 2 + chunkSize)
      pos = crlf + 2 + chunkSize + 2 // 跳过数据块 + 尾部 CRLF
    }
    responseBody = decoded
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
