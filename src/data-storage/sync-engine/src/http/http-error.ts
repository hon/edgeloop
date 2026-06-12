/**
 * 携带 HTTP 状态码和响应头的请求错误。
 *
 * 重试逻辑通过 status 判断是否可重试，通过 headers 读取 Retry-After。
 */
export class HttpError extends Error {
  /** HTTP 状态码 */
  readonly status: number
  /** 响应头（小写 key） */
  readonly headers: Record<string, string>
  /** 响应体文本（如有） */
  readonly body?: string

  constructor(
    message: string,
    status: number,
    headers: Record<string, string>,
    body?: string,
  ) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.headers = headers
    this.body = body
  }
}
