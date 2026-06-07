# 前端测试实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 scanner-ui 引入 Vitest + @testing-library/react + MSW 集成测试，替代手动浏览器点击验证。

**Architecture:** 测试运行在 Node.js 进程中，使用 jsdom 模拟浏览器环境。MSW 在进程层面拦截 fetch 请求，mock API 响应。组件通过 @testing-library/react 渲染并断言行为。测试与源码 co-located 存放。

**Tech Stack:** Vitest (已有), @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, MSW, jsdom

---

### Task 1: 安装依赖并添加测试脚本

**Files:**
- Modify: `apps/scanner/ui/package.json`

- [ ] **Step 1: 安装依赖**

```bash
pnpm add -D --filter @hon/trading-agents/scanner-ui \
  @testing-library/react \
  @testing-library/jest-dom \
  @testing-library/user-event \
  msw
```

Expected: 依赖安装成功，`ui/package.json` 的 `devDependencies` 中新增 4 条。

- [ ] **Step 2: 在 `ui/package.json` 中添加 test 脚本**

在 `scripts` 中添加：

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/package.json apps/scanner/ui/pnpm-lock.yaml
git commit -m "test: add frontend testing dependencies"
```

---

### Task 2: 创建测试基础设施（Vitest 配置 + MSW mock）

**Files:**
- Create: `apps/scanner/ui/vitest.config.ts`
- Create: `apps/scanner/ui/src/test/mocks/handlers.ts`
- Create: `apps/scanner/ui/src/test/mocks/server.ts`
- Create: `apps/scanner/ui/src/test/setup.ts`

- [ ] **Step 1: 创建 `vitest.config.ts`**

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

注意：使用 `@vitejs/plugin-react` 插件确保 JSX/TSX 在测试中正确转译。

- [ ] **Step 2: 创建目录结构和 MSW handlers**

```bash
mkdir -p apps/scanner/ui/src/test/mocks
```

- [ ] **Step 3: 创建 `src/test/mocks/handlers.ts`**

```typescript
import { http, HttpResponse } from 'msw'

const ruleMetas = [
  { id: 'rsi', name: 'RSI', description: '相对强弱指标' },
  { id: 'macd', name: 'MACD', description: '指数平滑异同平均' },
  { id: 'bollinger', name: '布林带', description: '布林带指标' },
]

export const handlers = [
  http.get('/api/rules', () => {
    return HttpResponse.json(ruleMetas)
  }),

  http.post('/api/scan-all', async ({ request }) => {
    const body = (await request.json()) as {
      source: string
      rules: Array<{ type: string }>
    }
    return HttpResponse.json({
      matched: [
        {
          symbol: 'ALPACA:BTC/USD',
          name: 'BTC/USD',
          interval: '1d',
          evidence: { [body.rules[0].type]: '触发信号' },
        },
      ],
    })
  }),
]

export const errorHandlers = {
  rules500: [http.get('/api/rules', () => new HttpResponse(null, { status: 500 }))],
  scan500: [
    http.post('/api/scan-all', () => new HttpResponse(null, { status: 500 })),
  ],
  emptyScan: [
    http.post('/api/scan-all', () => HttpResponse.json({ matched: [] })),
  ],
}
```

- [ ] **Step 4: 创建 `src/test/mocks/server.ts`**

```typescript
import { setupServer } from 'msw/node'
import { handlers } from './handlers'

export const server = setupServer(...handlers)
```

- [ ] **Step 5: 创建 `src/test/setup.ts`**

```typescript
import '@testing-library/jest-dom/vitest'
import { server } from './mocks/server'

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
```

- [ ] **Step 6: 创建 `src/test/setup.ts`（补充 Vitest 接口声明）**

Vitest 4 需要 `@vitest/expect` 类型扩展以支持 jest-dom 匹配器。检查 `ui/tsconfig.json`，确保 `types` 包含 `vitest/globals`（当前不启用 globals，通过 import 使用）。

不需要额外配置 — `@testing-library/jest-dom/vitest` 自动注册匹配器类型。

- [ ] **Step 7: 验证基础设施可用**

运行 `pnpm test`（在 ui 目录），预期输出类似：

```
> vitest run

 DEV  v4.x.x  apps/scanner/ui

No test files found, exiting with code 0
```

如果没有测试文件但 exit 0，说明配置正确。

- [ ] **Step 8: 提交**

```bash
git add apps/scanner/ui/vitest.config.ts apps/scanner/ui/src/test/
git commit -m "test: add vitest config and MSW mock infrastructure"
```

---

### Task 3: API 层测试

**Files:**
- Create: `apps/scanner/ui/src/api/scan.test.ts`

- [ ] **Step 1: 创建 `src/api/scan.test.ts`**

```typescript
import { describe, it, expect } from 'vitest'
import { fetchRules, scanAll } from './scan'

describe('fetchRules', () => {
  it('成功时返回规则列表', async () => {
    const rules = await fetchRules()
    expect(rules).toHaveLength(3)
    expect(rules[0]).toHaveProperty('id')
    expect(rules[0]).toHaveProperty('name')
    expect(rules[0]).toHaveProperty('description')
  })

  it('API 错误时抛出异常', async () => {
    // 此测试依赖 MSW handler 被覆盖为 500
    // 在 setup.ts 中已配置 server.resetHandlers()
    // 我们需要在单个测试中覆盖 handler
  })
})
```

注意：API 层测试依赖 MSW 自动拦截 fetch 请求。setup.ts 中的 `server.listen()` 已全局启用拦截。

- [ ] **Step 2: 实现 fetchRules 错误场景测试**

更新 `scan.test.ts`：

```typescript
import { describe, it, expect } from 'vitest'
import { fetchRules, scanAll } from './scan'
import { server } from '../test/mocks/server'
import { errorHandlers } from '../test/mocks/handlers'

describe('fetchRules', () => {
  it('成功时返回规则列表', async () => {
    const rules = await fetchRules()
    expect(rules).toHaveLength(3)
    expect(rules[0]).toHaveProperty('id')
    expect(rules[0]).toHaveProperty('name')
    expect(rules[0]).toHaveProperty('description')
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.rules500)
    await expect(fetchRules()).rejects.toThrow('获取规则列表失败')
  })
})

describe('scanAll', () => {
  it('发送正确请求体并返回结果', async () => {
    const result = await scanAll({ source: 'tickflow', ruleType: 'rsi' })
    expect(result.matched).toHaveLength(1)
    expect(result.matched[0].symbol).toBe('ALPACA:BTC/USD')
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.scan500)
    await expect(scanAll({ source: 'tickflow', ruleType: 'rsi' })).rejects.toThrow()
  })
})
```

- [ ] **Step 3: 运行测试验证通过**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 4 tests passing

```
 ✓ src/api/scan.test.ts (4)
   ✓ fetchRules (2)
     ✓ 成功时返回规则列表
     ✓ API 错误时抛出异常
   ✓ scanAll (2)
     ✓ 发送正确请求体并返回结果
     ✓ API 错误时抛出异常
```

- [ ] **Step 4: 提交**

```bash
git add apps/scanner/ui/src/api/scan.test.ts
git commit -m "test: add API layer tests for scan module"
```

---

### Task 4: MarketSelector 组件测试

**Files:**
- Create: `apps/scanner/ui/src/components/MarketSelector.test.tsx`

- [ ] **Step 1: 创建 `MarketSelector.test.tsx`**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MarketSelector from './MarketSelector'

describe('MarketSelector', () => {
  it('渲染两个市场按钮', () => {
    render(<MarketSelector value="tickflow" onChange={() => {}} />)
    expect(screen.getByText('A股')).toBeInTheDocument()
    expect(screen.getByText('OKX 永续合约')).toBeInTheDocument()
  })

  it('当前选中的按钮有 active class', () => {
    const { container } = render(
      <MarketSelector value="okx" onChange={() => {}} />,
    )
    const activeBtn = container.querySelector('.market-btn.active')
    expect(activeBtn).toHaveTextContent('OKX 永续合约')
  })

  it('点击按钮触发 onChange', async () => {
    const onChange = vi.fn()
    render(<MarketSelector value="tickflow" onChange={onChange} />)
    await userEvent.click(screen.getByText('OKX 永续合约'))
    expect(onChange).toHaveBeenCalledWith('okx')
  })
})
```

注意：按钮文本包含 emoji（`🇨🇳 A股`），使用 `toHaveTextContent` 匹配时注意包含 emoji 字符。上例中使用 `'A股'` 匹配 emoji 后的文本内容。

- [ ] **Step 2: 运行测试**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 7 tests passing (4 from Task 3 + 3 new)

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/src/components/MarketSelector.test.tsx
git commit -m "test: add MarketSelector component tests"
```

---

### Task 5: RulePicker 组件测试

**Files:**
- Create: `apps/scanner/ui/src/components/RulePicker.test.tsx`

- [ ] **Step 1: 创建 `RulePicker.test.tsx`**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RulePicker from './RulePicker'

const mockRules = [
  { id: 'rsi', name: 'RSI', description: '相对强弱指标' },
  { id: 'macd', name: 'MACD', description: '指数平滑异同平均' },
]

describe('RulePicker', () => {
  it('渲染规则列表', () => {
    render(
      <RulePicker
        rules={mockRules}
        selected=""
        onSelect={() => {}}
        loading={false}
      />,
    )
    expect(screen.getByText('RSI')).toBeInTheDocument()
    expect(screen.getByText('MACD')).toBeInTheDocument()
  })

  it('加载态显示加载提示', () => {
    render(
      <RulePicker
        rules={[]}
        selected=""
        onSelect={() => {}}
        loading={true}
      />,
    )
    expect(screen.getByText('加载规则中...')).toBeInTheDocument()
    expect(screen.queryByText('RSI')).not.toBeInTheDocument()
  })

  it('选中规则标记为 selected', () => {
    const { container } = render(
      <RulePicker
        rules={mockRules}
        selected="rsi"
        onSelect={() => {}}
        loading={false}
      />,
    )
    const selectedItem = container.querySelector('.rule-item.selected')
    expect(selectedItem).toHaveTextContent('RSI')
  })

  it('点击规则触发 onSelect', async () => {
    const onSelect = vi.fn()
    render(
      <RulePicker
        rules={mockRules}
        selected=""
        onSelect={onSelect}
        loading={false}
      />,
    )
    await userEvent.click(screen.getByText('MACD'))
    expect(onSelect).toHaveBeenCalledWith('macd')
  })
})
```

- [ ] **Step 2: 运行测试**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 11 tests passing (7 + 4 new)

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/src/components/RulePicker.test.tsx
git commit -m "test: add RulePicker component tests"
```

---

### Task 6: ScanButton 组件测试

**Files:**
- Create: `apps/scanner/ui/src/components/ScanButton.test.tsx`

- [ ] **Step 1: 创建 `ScanButton.test.tsx`**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ScanButton from './ScanButton'

describe('ScanButton', () => {
  it('无选中规则时 disabled', () => {
    render(<ScanButton disabled={true} scanning={false} onClick={() => {}} />)
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
  })

  it('扫描中显示 loading 文本且 disabled', () => {
    render(<ScanButton disabled={false} scanning={true} onClick={() => {}} />)
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
    expect(btn).toHaveTextContent('扫描中...')
  })

  it('可点击时触发 onClick', async () => {
    const onClick = vi.fn()
    render(<ScanButton disabled={false} scanning={false} onClick={onClick} />)
    await userEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledOnce()
  })
})
```

- [ ] **Step 2: 运行测试**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 14 tests passing (11 + 3 new)

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/src/components/ScanButton.test.tsx
git commit -m "test: add ScanButton component tests"
```

---

### Task 7: ScanResult 组件测试

**Files:**
- Create: `apps/scanner/ui/src/components/ScanResult.test.tsx`

- [ ] **Step 1: 创建 `ScanResult.test.tsx`**

```typescript
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ScanResult from './ScanResult'

const mockMatched = [
  {
    symbol: 'ALPACA:BTC/USD',
    name: 'BTC/USD',
    interval: '1d' as const,
    evidence: { rsi: '触发信号' },
  },
]

describe('ScanResult', () => {
  it('扫描中不显示任何内容', () => {
    const { container } = render(
      <ScanResult matched={[]} scanning={true} error={null} />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('错误时显示错误信息', () => {
    render(
      <ScanResult matched={[]} scanning={false} error="网络错误" />,
    )
    expect(screen.getByText('网络错误')).toBeInTheDocument()
  })

  it('有结果时渲染标的列表', () => {
    render(
      <ScanResult matched={mockMatched} scanning={false} error={null} />,
    )
    expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    expect(screen.getByText('BTC/USD')).toBeInTheDocument()
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('空结果且非扫描态时不显示', () => {
    const { container } = render(
      <ScanResult matched={[]} scanning={false} error={null} />,
    )
    expect(container.innerHTML).toBe('')
  })
})
```

- [ ] **Step 2: 运行测试**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 18 tests passing (14 + 4 new)

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/src/components/ScanResult.test.tsx
git commit -m "test: add ScanResult component tests"
```

---

### Task 8: App 集成测试（主流程）

**Files:**
- Create: `apps/scanner/ui/src/App.test.tsx`

- [ ] **Step 1: 创建 `App.test.tsx`**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { server } from './test/mocks/server'
import { errorHandlers } from './test/mocks/handlers'

describe('App 集成测试', () => {
  it('首次加载时获取规则列表并渲染', async () => {
    render(<App />)
    // 等待规则加载完成
    await waitFor(() => {
      expect(screen.getByText('RSI')).toBeInTheDocument()
    })
    expect(screen.getByText('MACD')).toBeInTheDocument()
    expect(screen.getByText('布林带')).toBeInTheDocument()
  })

  it('完整流程：选市场 → 选规则 → 扫描 → 显示结果', async () => {
    render(<App />)
    // 等待规则加载
    await screen.findByText('RSI')

    // 选择 OKX 市场
    await userEvent.click(screen.getByText('OKX 永续合约'))

    // 选择 MACD 规则
    await userEvent.click(screen.getByText('MACD'))

    // 点击扫描
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    // 等待结果
    await waitFor(() => {
      expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    })
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('API 报错时显示错误信息', async () => {
    server.use(...errorHandlers.rules500)
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/获取规则列表失败/)).toBeInTheDocument()
    })
  })

  it('扫描结果为空时显示空态', async () => {
    render(<App />)
    await screen.findByText('RSI')

    server.use(...errorHandlers.emptyScan)
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    // 空结果时 ScanResult 返回 null，不渲染任何结果
    await waitFor(() => {
      expect(screen.queryByText('ALPACA:BTC/USD')).not.toBeInTheDocument()
    })
  })
})
```

- [ ] **Step 2: 运行测试**

```bash
cd apps/scanner/ui && pnpm test
```

Expected: 22 tests passing (18 + 4 new)

```
 ✓ src/api/scan.test.ts (4)
 ✓ src/components/MarketSelector.test.tsx (3)
 ✓ src/components/RulePicker.test.tsx (4)
 ✓ src/components/ScanButton.test.tsx (3)
 ✓ src/components/ScanResult.test.tsx (4)
 ✓ src/App.test.tsx (4)
 Test Files  6 passed (6)
      Tests  22 passed (22)
```

- [ ] **Step 3: 提交**

```bash
git add apps/scanner/ui/src/App.test.tsx
git commit -m "test: add App integration tests"
```

---

### Task 9: 全量验证与收尾

- [ ] **Step 1: 在项目根目录运行全量测试**

```bash
pnpm test
```

Expected: 后端 scanner 测试 + 前端测试全部通过。

- [ ] **Step 2: 运行前端类型检查**

```bash
cd apps/scanner/ui && pnpm typecheck
```

Expected: 无类型错误。新增的测试文件中 import 的 API 类型应与源码一致。

- [ ] **Step 3: 最终提交**

```bash
git add -A
git commit -m "test: complete frontend testing infrastructure"
```

---

### 文件清单

**新文件 (10 个):**
| 文件 | 用途 |
|------|------|
| `apps/scanner/ui/vitest.config.ts` | Vitest 配置（jsdom + React 插件） |
| `apps/scanner/ui/src/test/setup.ts` | 全局 setup（jest-dom + MSW lifecycle） |
| `apps/scanner/ui/src/test/mocks/handlers.ts` | MSW 请求处理器 |
| `apps/scanner/ui/src/test/mocks/server.ts` | MSW server 实例 |
| `apps/scanner/ui/src/api/scan.test.ts` | API 层测试 |
| `apps/scanner/ui/src/components/MarketSelector.test.tsx` | MarketSelector 测试 |
| `apps/scanner/ui/src/components/RulePicker.test.tsx` | RulePicker 测试 |
| `apps/scanner/ui/src/components/ScanButton.test.tsx` | ScanButton 测试 |
| `apps/scanner/ui/src/components/ScanResult.test.tsx` | ScanResult 测试 |
| `apps/scanner/ui/src/App.test.tsx` | App 集成测试 |

**修改文件 (1 个):**
| 文件 | 变更 |
|------|------|
| `apps/scanner/ui/package.json` | 添加 test 脚本 + 4 个 devDependencies |
