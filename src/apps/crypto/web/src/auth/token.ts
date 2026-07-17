/**
 * 前端 Token 管理工具。
 *
 * 使用 localStorage 存储 JWT token，所有 API 请求通过 `authHeaders()` 添加
 * `Authorization: Bearer <token>` 头。与 admin 应用的 token 工具保持一致。
 */

const TOKEN_KEY = 'edgeloop_token'

/**
 * 获取存储的 JWT token。
 * @returns token 字符串，未登录时返回 null
 */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

/**
 * 存储 JWT token。
 * @param token - 登录后获取的 token
 */
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

/**
 * 清除 JWT token（登出）。
 */
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

/**
 * 返回包含 Authorization 头的 Record 对象，用于 fetch 请求。
 * 未登录时返回空对象（dev 兼容模式下后端自动放行）。
 */
export function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/**
 * 判断当前是否已登录（token 是否存在）。
 * 注意：不校验 token 是否过期，过期由 API 401 响应驱动跳转。
 */
export function isAuthenticated(): boolean {
  return getToken() !== null
}

/**
 * 从 JWT token 中解码用户角色（仅解码 payload，不做签名校验）。
 * 签名校验由服务端中间件完成，前端仅用于 UI 显示。
 *
 * @returns 用户角色，无法解码时返回 null
 */
export function getUserRole(): string | null {
  const token = getToken()
  if (!token) return null
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(atob(parts[1]))
    return payload.role ?? null
  } catch {
    return null
  }
}
