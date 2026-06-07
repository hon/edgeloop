# 前端测试策略

## 概述

为项目中所有用户操作型功能（React 前端）建立分层测试体系，替代手动浏览器点击验证。

## 测试分层

```
                    ┌──────────────┐
                    │   E2E 测试    │  ← 项目成长后引入，Playwright
                    │  (跨 app 流程) │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  集成测试     │  ← 现在引入，核心
                    │  (组件交互 +  │
                    │   API 调用)   │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  单元测试     │  ← 已有（后端 22 个 Vitest）
                    │  (业务逻辑)   │
                    └──────────────┘
```

## 技术栈

| 层 | 工具 | 用途 |
|----|------|------|
| 测试运行器 | Vitest（项目已有） | 与后端测试统一 |
| 组件渲染 | @testing-library/react | 渲染 React 组件 |
| DOM 断言 | @testing-library/jest-dom | 语义化匹配器（toBeInTheDocument 等） |
| 用户交互 | @testing-library/user-event | 模拟真实点击、输入 |
| API Mock | MSW (Mock Service Worker) | 拦截 fetch，mock API 响应 |
| 运行环境 | jsdom（Vitest 内置） | 浏览器 DOM 模拟 |

## 目录结构约定

测试文件与源码**同目录存放**（co-located），与项目已有后端测试规范一致。

```
apps/scanner/web/src/
  components/
    MarketSelector.tsx
    MarketSelector.test.tsx       ← 新增
    RulePicker.tsx
    RulePicker.test.tsx          ← 新增
    ScanButton.tsx
    ScanButton.test.tsx          ← 新增
    ScanResult.tsx
    ScanResult.test.tsx          ← 新增
  api/
    scan.ts
    scan.test.ts                 ← 新增
  App.tsx
  App.test.tsx                   ← 新增（主流程集成测试）
  test/
    mocks/
      handlers.ts                ← MSW 处理器
      server.ts                  ← MSW server 实例
    setup.ts                     ← Vitest 全局 setup
```

## MSW Mock 架构

测试在 Node.js 进程中运行，不启动真实服务器：

```
React 组件          MSW 拦截器          测试断言
  (真实渲染)          (mock 响应)         (验证结果)
     │                    │                 │
     │── fetch(/api/rules) │                 │
     │───────────────────→│                 │
     │                    │ 返回 RuleMeta[] │
     │←───────────────────│                 │
     │                    │                 │── expect(规则列表已渲染)
     │── fetch(POST /api/scan-all)          │
     │───────────────────→│                 │
     │                    │ 返回 ScanResponse│
     │←───────────────────│                 │── expect(结果列表已渲染)
```

handlers 分层设计：

| Handler 集 | 用途 |
|------------|------|
| `handlers` | 正常场景默认返回（规则列表、匹配结果） |
| `errorHandlers` | 错误场景（500、空列表、超时） |

## 测试范围

### API 层 (`api/scan.test.ts`)

| 测试 | 场景 |
|------|------|
| fetchRules 成功 | 返回 RuleMeta[] |
| fetchRules 失败 | 网络错误时抛异常 |
| scanAll 请求格式 | 发送 POST 到 /api/scan-all，body 正确 |
| scanAll 成功 | 返回 ScanResponse |
| scanAll 失败 | 服务器 4xx/5xx 时抛异常 |

### 组件测试

| 组件 | 测试场景 |
|------|---------|
| MarketSelector | 渲染两个按钮、选中态样式、点击切换 |
| RulePicker | 渲染列表、加载态、单选切换 |
| ScanButton | disabled 态、加载态、点击触发 |
| ScanResult | 加载态、错误态、结果列表、空结果 |

### 集成测试 (`App.test.tsx`)

| 测试场景 | 说明 |
|----------|------|
| 首次加载获取规则 | 验证 useEffect 调用 fetchRules |
| 完整用户流程 | 选市场 → 选规则 → 点扫描 → 显示结果 |
| 扫描失败 | API 报错时显示错误信息 |
| 空结果 | API 返回空列表时显示"未匹配" |

## Vitest 配置

`apps/scanner/web/vitest.config.ts`（新增）：

```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
```

`apps/scanner/web/src/test/mocks/handlers.ts`（新增）：

```typescript
import { http, HttpResponse } from 'msw'

/** 正常场景 handlers — 测试默认使用 */
export const handlers = [
  http.get('/api/rules', () => {
    return HttpResponse.json([
      { id: 'rsi', name: 'RSI', description: '相对强弱指标' },
      { id: 'macd', name: 'MACD', description: '指数平滑异同平均' },
      { id: 'bollinger', name: '布林带', description: '布林带指标' },
    ])
  }),

  http.post('/api/scan-all', async ({ request }) => {
    const body = (await request.json()) as { source: string; rules: Array<{ type: string }> }
    return HttpResponse.json({
      matched: [
        {
          symbol: 'ALPACA:BTC/USD',
          name: 'BTC/USD',
          interval: '1d',
          evidence: { [body.rules[0].type]: '触发' },
        },
      ],
    })
  }),
]

/** 错误场景 handlers — 各测试按需覆盖 */
export const errorHandlers = {
  rules500: [http.get('/api/rules', () => new HttpResponse(null, { status: 500 }))],
  scan500: [http.post('/api/scan-all', () => new HttpResponse(null, { status: 500 }))],
  emptyScan: [http.post('/api/scan-all', () => HttpResponse.json({ matched: [] }))],
}
```

`apps/scanner/web/src/test/mocks/server.ts`（新增）：

```typescript
import { setupServer } from 'msw/node'
import { handlers } from './handlers'

export const server = setupServer(...handlers)
```

`apps/scanner/web/src/test/setup.ts`（新增）：

```typescript
import '@testing-library/jest-dom/vitest'
import { server } from './mocks/server'

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
```

单个测试中可按需覆盖 handler：

```typescript
import { server } from '../../test/mocks/server'
import { errorHandlers } from '../../test/mocks/handlers'

it('API 报错时显示错误信息', async () => {
  server.use(...errorHandlers.rules500)
  render(<App />)
  expect(await screen.findByText(/获取规则列表失败/)).toBeInTheDocument()
})
```

## CI 集成

根目录 `pnpm test` 已通过 `pnpm -r test` 递归执行所有子包 test 脚本。ui 目录添加 test 脚本后自动纳入：

```json
// apps/scanner/web/package.json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

## E2E 预留（当前不实施，项目有 2+ 个 app 时启用）

判断标准：当出现以下任一情况时启动 E2E
- 有 2+ 个独立 app 需要验证跨 app 用户流程
- 单个 app 的用户操作流程超过 5 步（多页面导航等）
- 集成测试无法覆盖的浏览器特有行为（页面跳转、localStorage 等）

当前只搭框架、不写用例：

```
e2e/
  playwright.config.ts     ← 预留配置（暂空）
  tests/                   ← 未来放 Playwright 用例
```

根 `package.json` 添加入口（当前空转）：

```json
{
  "scripts": {
    "test:e2e": "echo 'E2E tests not yet configured'",
    "test:e2e:ci": "playwright test"
  }
}
```

## 开发工作流变化

| 操作 | 之前 | 之后 |
|------|------|------|
| 开发组件 | vite dev + 浏览器手动点 | vite dev + pnpm test:watch 自动验证 |
| 修改 API 逻辑 | 手动重启 + 点页面 | pnpm test:watch 秒级反馈 |
| 提 PR 前 | 后端 pnpm test + 手动点前端 | pnpm test 全覆盖 |
