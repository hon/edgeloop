import { describe, it, expect } from 'vitest'
import Fastify from 'fastify'
import { signToken } from '@hon/edgeloop/shared-auth'
import pretradeRoutes from '../pretrade'

// 模块加载阶段即设好 JWT_SECRET，使下方 signToken 调用与 requireAuth 运行时校验可用
process.env.JWT_SECRET = 'x'.repeat(32)
const TRADER_A = '11111111-1111-1111-1111-111111111111'
const TRADER_B = '22222222-2222-2222-2222-222222222222'

// ponytail: 仅覆盖本测试用到的查询分支，不模拟全量 SQL 引擎
function makeMockSql() {
  const fn = (strings: TemplateStringsArray, ..._values: unknown[]) => {
    const sql = strings.join('?')
    if (sql.includes('CREATE TABLE') || sql.includes('CREATE INDEX') || sql.includes('ALTER TABLE')) {
      return Promise.resolve([])
    }
    // 单资源查询（详情/更新/删除前的 ownership 校验）：返回属于 TRADER_A 的行
    if (sql.includes('FROM pretrade_templates WHERE id =')) {
      return Promise.resolve([{ id: 'rec-1', user_id: TRADER_A }])
    }
    if (sql.includes('FROM pretrade_checks WHERE id =')) {
      return Promise.resolve([{ id: 'rec-1', user_id: TRADER_A }])
    }
    // 列表查询：返回属于请求用户的行
    if (sql.includes('FROM pretrade_templates') || sql.includes('FROM pretrade_checks')) {
      return Promise.resolve([{ id: 'rec-1', user_id: TRADER_A }])
    }
    return Promise.resolve([])
  }
  ;(fn as unknown as { json: (v: unknown) => unknown }).json = (v: unknown) => v
  return fn as unknown as (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>
}

function makeApp() {
  const app = Fastify()
  app.register(pretradeRoutes, { prefix: '/api', sql: makeMockSql() })
  return app
}

describe('pretrade 鉴权与越权隔离', () => {
  const tokenA = signToken(TRADER_A, 'trader')
  const tokenB = signToken(TRADER_B, 'trader')

  it('无 token 访问受保护路由返回 401', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({ method: 'GET', url: '/api/pretrade/templates/rec-1' })
    expect(res.statusCode).toBe(401)
    await app.close()
  })

  it('本人 token 访问自己的模版返回 200', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/pretrade/templates/rec-1',
      headers: { authorization: `Bearer ${tokenA}` },
    })
    expect(res.statusCode).toBe(200)
    await app.close()
  })

  it('他人 token 访问同一模版返回 403（越权隔离）', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/pretrade/templates/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })

  it('他人 token 删除他人模版返回 403', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/pretrade/templates/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })

  it('本人 token 访问自己的检查记录返回 200', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/pretrade/checks/rec-1',
      headers: { authorization: `Bearer ${tokenA}` },
    })
    expect(res.statusCode).toBe(200)
    await app.close()
  })

  it('他人 token 访问他人检查记录返回 403', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/pretrade/checks/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })
})
