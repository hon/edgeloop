import { describe, it, expect, beforeAll } from 'vitest'
import Fastify from 'fastify'
import { signToken } from '@hon/edgeloop/shared-auth'
import summaryRoutes from '../summary'

// 模块加载阶段即设好 JWT_SECRET，使下方 signToken 调用与 requireAuth 运行时校验可用
process.env.JWT_SECRET = 'x'.repeat(32)
const TRADER_A = '11111111-1111-1111-1111-111111111111'
const TRADER_B = '22222222-2222-2222-2222-222222222222'

// ponytail: 仅覆盖本测试用到的查询分支，不模拟全量 SQL 引擎
function makeMockSql() {
  const fn = (strings: TemplateStringsArray, ..._values: unknown[]) => {
    const sql = strings.join('?')
    if (sql.includes('CREATE TABLE') || sql.includes('CREATE INDEX')) {
      return Promise.resolve([])
    }
    // GET /summary/:id 与 /summary/templates/:id 的单资源查询
    if (sql.includes('FROM summaries WHERE id =') || sql.includes('FROM summary_templates WHERE id =')) {
      return Promise.resolve([{ id: 'rec-1', trader_id: TRADER_A }])
    }
    return Promise.resolve([])
  }
  ;(fn as unknown as { json: (v: unknown) => unknown }).json = (v: unknown) => v
  return fn as unknown as (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>
}

function makeApp() {
  const app = Fastify()
  app.register(summaryRoutes, { prefix: '/api', sql: makeMockSql() })
  return app
}

describe('summary 鉴权与越权隔离（Phase C）', () => {
  const tokenA = signToken(TRADER_A, 'trader')
  const tokenB = signToken(TRADER_B, 'trader')

  it('无 token 访问受保护路由返回 401', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({ method: 'GET', url: '/api/summary/rec-1' })
    expect(res.statusCode).toBe(401)
    await app.close()
  })

  it('本人 token 访问自己的总结返回 200', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/summary/rec-1',
      headers: { authorization: `Bearer ${tokenA}` },
    })
    expect(res.statusCode).toBe(200)
    await app.close()
  })

  it('他人 token 访问同一总结返回 403（越权隔离）', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/summary/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })

  it('他人 token 访问他人模板返回 403', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'GET',
      url: '/api/summary/templates/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })

  it('他人 token PUT 他人总结返回 403', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'PUT',
      url: '/api/summary/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { answers: { q1: 'x' } },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })

  it('他人 token DELETE 他人总结返回 403', async () => {
    const app = makeApp()
    await app.ready()
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/summary/rec-1',
      headers: { authorization: `Bearer ${tokenB}` },
    })
    expect(res.statusCode).toBe(403)
    await app.close()
  })
})
