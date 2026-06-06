# Scanner UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a React UI to the scanner for market selection, rule selection, and full-market scanning.

**Architecture:** React SPA (Vite) inside `apps/scanner/ui/`, served in production by Fastify via `@fastify/static`. Two new backend endpoints: `GET /api/rules` (rule metadata list) and `POST /api/scan-all` (scan all available symbols from a data source).

**Tech Stack:** Fastify (backend), Vite + React 19 + TypeScript (frontend), CSS Modules (styling)

---

### Task 1: Add `GET /api/rules` backend endpoint

**Files:**
- Create: `apps/scanner/src/scanner-metadata-routes.ts`
- Test: `apps/scanner/src/scanner-metadata-routes.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// scanner-metadata-routes.test.ts
import Fastify from 'fastify'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'

describe('GET /api/rules', () => {
  it('should return list of registered rules with id, name, description', async () => {
    const app = Fastify()
    await registerScannerMetadataRoutes(app)
    await app.ready()

    const res = await app.inject({ method: 'GET', url: '/api/rules' })
    expect(res.statusCode).toBe(200)

    const body = JSON.parse(res.body)
    expect(Array.isArray(body)).toBe(true)
    expect(body.length).toBeGreaterThan(0)

    const rule = body[0]
    expect(rule).toHaveProperty('id')
    expect(rule).toHaveProperty('name')
    expect(rule).toHaveProperty('description')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/scanner test -- src/scanner-metadata-routes.test.ts`
Expected: FAIL — `Cannot find module`

- [ ] **Step 3: Write minimal implementation**

```typescript
// scanner-metadata-routes.ts
import type { FastifyInstance } from 'fastify'
import { ruleRegistry } from './rules'

export async function registerScannerMetadataRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/rules', async () => {
    const rules = Array.from(ruleRegistry.values())
    return rules.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
    }))
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @hon/trading-agents/scanner test -- src/scanner-metadata-routes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/scanner/src/scanner-metadata-routes.ts apps/scanner/src/scanner-metadata-routes.test.ts
git commit -m "feat: add GET /api/rules endpoint for rule metadata"
```

---

### Task 2: Add `POST /api/scan-all` backend endpoint

**Files:**
- Create: `apps/scanner/src/scanner-all-routes.ts`
- Modify: `apps/scanner/src/scanner-service.ts` (add helper to convert SymbolDescriptor to symbol string)
- Test: `apps/scanner/src/scanner-all-routes.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// scanner-all-routes.test.ts
import Fastify from 'fastify'
import { registerScannerAllRoutes } from './scanner-all-routes'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import { BehaviorSubject } from 'rxjs'

function createMockPlugin(): DataSourcePlugin {
  return {
    id: 'test',
    async connect() {},
    async disconnect() {},
    async availableSymbols() {
      return [
        { exchange: 'TEST', base: 'SYM1' },
        { exchange: 'TEST', base: 'SYM2' },
      ]
    },
    async fetchHistorical() {
      return []
    },
    subscribe() { return new BehaviorSubject(null as never) },
    unsubscribe() {},
  }
}

describe('POST /api/scan-all', () => {
  it('should return 503 when no plugin', async () => {
    const app = Fastify()
    await registerScannerAllRoutes(app)
    await app.ready()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: { source: 'test', rules: [{ type: 'volume_spike', params: {} }] },
    })
    expect(res.statusCode).toBe(503)
  })

  it('should scan all symbols from availableSymbols()', async () => {
    const app = Fastify()
    const plugin = createMockPlugin()
    await registerScannerAllRoutes(app, plugin)
    await app.ready()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: { source: 'test', rules: [{ type: 'volume_spike', params: {} }] },
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body).toHaveProperty('matched')
    expect(Array.isArray(body.matched)).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/scanner test -- src/scanner-all-routes.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// scanner-all-routes.ts
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { FastifyInstance } from 'fastify'
import { performScan } from './scanner-service'

interface ScanAllRequest {
  source: string
  interval?: string
  from?: number
  to?: number
  rules: Array<{ type: string; params: Record<string, unknown> }>
}

/** 将 SymbolDescriptor 转换为 "EXCHANGE:BASE" 格式字符串 */
function descriptorToSymbol(desc: { exchange: string; base: string; quote?: string }): string {
  return desc.quote ? `${desc.exchange}:${desc.base}/${desc.quote}` : `${desc.exchange}:${desc.base}`
}

export async function registerScannerAllRoutes(
  app: FastifyInstance,
  plugin?: DataSourcePlugin,
): Promise<void> {
  app.post<{ Body: ScanAllRequest }>('/api/scan-all', async (request, reply) => {
    if (!plugin) {
      return reply.status(503).send({ error: '无可用数据源，请先连接插件' })
    }

    const { interval = '1d', from = Date.now() - 90 * 86_400_000, to = Date.now(), rules } = request.body

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    try {
      const descriptors = await plugin.availableSymbols()
      const symbols = descriptors.map(descriptorToSymbol)

      const result = await performScan(plugin, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '全市场扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @hon/trading-agents/scanner test -- src/scanner-all-routes.test.ts`
Expected: PASS

- [ ] **Step 5: Run all existing tests to confirm no regression**

Run: `pnpm --filter @hon/trading-agents/scanner test`
Expected: all 47+ tests pass

- [ ] **Step 6: Commit**

```bash
git add apps/scanner/src/scanner-all-routes.ts apps/scanner/src/scanner-all-routes.test.ts
git commit -m "feat: add POST /api/scan-all endpoint for full market scanning"
```

---

### Task 3: Register new routes + add static file serving in index.ts

**Files:**
- Modify: `apps/scanner/src/index.ts`
- Modify: `apps/scanner/package.json`

- [ ] **Step 1: Add `@fastify/static` dependency**

```bash
pnpm --filter @hon/trading-agents/scanner add @fastify/static
```

- [ ] **Step 2: Update `index.ts` to register new routes and static serving**

```typescript
// apps/scanner/src/index.ts — modified to add new imports and registrations
import path from 'node:path'
import fastifyStatic from '@fastify/static'
import { config } from 'dotenv'
config({ path: '../../.env' })
import Fastify from 'fastify'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import { registerScannerRoutes } from './scanner-routes'
import { registerScannerAllRoutes } from './scanner-all-routes'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import './rules'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  const app = Fastify({ logger: true })

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 注册 API 路由（无数据源也能返回规则列表）
  await registerScannerMetadataRoutes(app)

  let plugin: DataSourcePlugin | undefined

  if (process.env.TICKFLOW_API_KEY) {
    try {
      plugin = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
      await plugin.connect({})
      app.log.info('✓ tickflow 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ tickflow 数据源连接失败')
    }
  }

  if (!plugin && process.env.OKX_API_KEY) {
    try {
      const okxPlugin = new OkxPlugin({
        apiKey: process.env.OKX_API_KEY,
        secretKey: process.env.OKX_SECRET_KEY ?? '',
        passphrase: process.env.OKX_PASSPHRASE ?? '',
      })
      await okxPlugin.connect({})
      plugin = okxPlugin
      app.log.info('✓ okx 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ okx 数据源连接失败')
    }
  }

  if (!plugin) {
    app.log.warn('所有数据源均未连接，POST /scan 和 /api/scan-all 将返回 503')
  }

  // 注册扫描路由
  await registerScannerRoutes(app, plugin)
  await registerScannerAllRoutes(app, plugin)

  // 托管前端静态文件（生产构建后）
  const publicDir = path.join(import.meta.dirname, '../dist-public')
  try {
    await app.register(fastifyStatic, {
      root: publicDir,
      prefix: '/',
      wildcard: false,
    })
    app.log.info(`✓ 前端静态文件已挂载: ${publicDir}`)
  } catch {
    app.log.info('前端静态文件目录不存在，仅 API 模式运行')
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Scanner service listening on ${HOST}:${PORT}`)
    app.log.info(plugin ? 'POST /scan → TickFlow A 股数据' : 'POST /scan → 503 (无数据源)')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
```

- [ ] **Step 3: Verify server starts correctly**

Run: `pnpm --filter @hon/trading-agents/scanner build`
Expected: build succeeds

- [ ] **Step 4: Run all tests**

Run: `pnpm --filter @hon/trading-agents/scanner test`
Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add apps/scanner/src/index.ts apps/scanner/package.json pnpm-lock.yaml
git commit -m "feat: register scan-all and rules endpoints, add static file serving"
```

---

### Task 4: Scaffold Vite + React frontend project

**Files:**
- Create: `apps/scanner/ui/package.json`
- Create: `apps/scanner/ui/tsconfig.json`
- Create: `apps/scanner/ui/tsconfig.node.json`
- Create: `apps/scanner/ui/vite.config.ts`
- Create: `apps/scanner/ui/index.html`
- Create: `apps/scanner/ui/src/main.tsx`
- Create: `apps/scanner/ui/src/vite-env.d.ts`

- [ ] **Step 1: Create `ui/package.json`**

```json
{
  "name": "@hon/trading-agents/scanner-ui",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "react": "^19.1.0",
    "react-dom": "^19.1.0"
  },
  "devDependencies": {
    "@types/react": "^19.1.2",
    "@types/react-dom": "^19.1.2",
    "@vitejs/plugin-react": "^4.4.1",
    "typescript": "^6.0.3",
    "vite": "^6.3.2"
  }
}
```

- [ ] **Step 2: Create `ui/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create `ui/tsconfig.node.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true
  },
  "include": ["vite.config.ts"]
}
```

- [ ] **Step 4: Create `ui/vite.config.ts`**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist-public',
    emptyOutDir: true,
  },
})
```

- [ ] **Step 5: Create `ui/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Scanner - 交易扫描器</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `ui/src/main.tsx`**

```typescript
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './App.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

- [ ] **Step 7: Create `ui/src/vite-env.d.ts`**

```typescript
/// <reference types="vite/client" />
```

- [ ] **Step 8: Install dependencies and verify build**

Run: `cd apps/scanner/ui && pnpm install && pnpm build`
Expected: builds successfully, outputs to `apps/scanner/dist-public/`

- [ ] **Step 9: Add `.gitignore` entry if needed**

```bash
# Already in root .gitignore: dist/
# dist-public/ will be covered by the dist/ pattern
```

- [ ] **Step 10: Commit**

```bash
git add apps/scanner/ui/
git commit -m "feat: scaffold Vite + React frontend for scanner UI"
```

---

### Task 5: Implement frontend types and API client

**Files:**
- Create: `apps/scanner/ui/src/types.ts`
- Create: `apps/scanner/ui/src/api/scan.ts`

- [ ] **Step 1: Create `ui/src/types.ts`**

```typescript
/** 规则元数据（来自 GET /api/rules） */
export interface RuleMeta {
  id: string
  name: string
  description: string
}

/** 匹配的标的 */
export interface MatchedSymbol {
  symbol: string
  name: string
  interval: string
  evidence: Record<string, string>
}

/** 扫描响应 */
export interface ScanResponse {
  matched: MatchedSymbol[]
}
```

- [ ] **Step 2: Create `ui/src/api/scan.ts`**

```typescript
import type { RuleMeta, ScanResponse } from '../types'

const API_BASE = '/api'

/** 获取规则列表 */
export async function fetchRules(): Promise<RuleMeta[]> {
  const res = await fetch(`${API_BASE}/rules`)
  if (!res.ok) throw new Error(`获取规则列表失败: ${res.statusText}`)
  return res.json()
}

/** 执行全市场扫描 */
export async function scanAll(options: {
  source: string
  ruleType: string
}): Promise<ScanResponse> {
  const res = await fetch(`${API_BASE}/scan-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: options.source,
      rules: [{ type: options.ruleType, params: {} }],
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || `扫描失败: ${res.statusText}`)
  }
  return res.json()
}
```

- [ ] **Step 3: Verify typecheck passes**

Run: `cd apps/scanner/ui && pnpm typecheck`
Expected: No type errors

- [ ] **Step 4: Commit**

```bash
git add apps/scanner/ui/src/types.ts apps/scanner/ui/src/api/scan.ts
git commit -m "feat: add frontend types and API client"
```

---

### Task 6: Implement Frontend Components

**Files:**
- Create: `apps/scanner/ui/src/components/MarketSelector.tsx`
- Create: `apps/scanner/ui/src/components/RulePicker.tsx`
- Create: `apps/scanner/ui/src/components/ScanButton.tsx`
- Create: `apps/scanner/ui/src/components/ScanResult.tsx`

- [ ] **Step 1: Create `MarketSelector.tsx`**

```typescript
import type { FC } from 'react'

interface Props {
  value: string
  onChange: (source: string) => void
}

const MARKETS = [
  { value: 'tickflow', label: '🇨🇳 A股', desc: '沪深两市股票 (TickFlow)' },
  { value: 'okx', label: 'OKX 永续合约', desc: '数字货币永续合约 (OKX)' },
]

const MarketSelector: FC<Props> = ({ value, onChange }) => (
  <div className="market-selector">
    <label className="section-label">选择市场</label>
    <div className="market-options">
      {MARKETS.map((m) => (
        <button
          key={m.value}
          className={`market-btn ${value === m.value ? 'active' : ''}`}
          onClick={() => onChange(m.value)}
          title={m.desc}
        >
          {m.label}
        </button>
      ))}
    </div>
  </div>
)

export default MarketSelector
```

- [ ] **Step 2: Create `RulePicker.tsx`**

```typescript
import type { FC } from 'react'
import type { RuleMeta } from '../types'

interface Props {
  rules: RuleMeta[]
  selected: string
  onSelect: (ruleId: string) => void
  loading: boolean
}

const RulePicker: FC<Props> = ({ rules, selected, onSelect, loading }) => (
  <div className="rule-picker">
    <label className="section-label">
      扫描规则
      <span className="label-hint">（单选·悬停查看说明）</span>
    </label>
    {loading ? (
      <p className="loading-text">加载规则中...</p>
    ) : (
      <div className="rule-list">
        {rules.map((rule) => (
          <label
            key={rule.id}
            className={`rule-item ${selected === rule.id ? 'selected' : ''}`}
            title={rule.description}
          >
            <input
              type="radio"
              name="rule"
              value={rule.id}
              checked={selected === rule.id}
              onChange={() => onSelect(rule.id)}
            />
            <span className="rule-name">{rule.name}</span>
            <span className="rule-info">ⓘ</span>
          </label>
        ))}
      </div>
    )}
  </div>
)

export default RulePicker
```

- [ ] **Step 3: Create `ScanButton.tsx`**

```typescript
import type { FC } from 'react'

interface Props {
  disabled: boolean
  scanning: boolean
  onClick: () => void
}

const ScanButton: FC<Props> = ({ disabled, scanning, onClick }) => (
  <div className="scan-button-wrapper">
    <button
      className="scan-button"
      disabled={disabled || scanning}
      onClick={onClick}
    >
      {scanning ? '⏳ 扫描中...' : '🚀 开始扫描'}
    </button>
  </div>
)

export default ScanButton
```

- [ ] **Step 4: Create `ScanResult.tsx`**

```typescript
import type { FC } from 'react'
import type { MatchedSymbol } from '../types'

interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
}

const ScanResult: FC<Props> = ({ matched, scanning, error }) => {
  if (scanning) return null
  if (error) {
    return (
      <div className="scan-result">
        <div className="error-message">❌ {error}</div>
      </div>
    )
  }
  if (matched.length === 0) return null

  return (
    <div className="scan-result">
      <label className="section-label">
        扫描结果（{matched.length} 个匹配）
      </label>
      <div className="result-list">
        {matched.map((item) => (
          <div key={item.symbol} className="result-item">
            <div className="result-info">
              <span className="result-symbol">{item.symbol}</span>
              <span className="result-name">{item.name}</span>
            </div>
            <div className="result-evidence">
              {Object.entries(item.evidence).map(([key, val]) => (
                <span key={key} className="evidence-tag">{val}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ScanResult
```

- [ ] **Step 5: Verify typecheck**

Run: `cd apps/scanner/ui && pnpm typecheck`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add apps/scanner/ui/src/components/
git commit -m "feat: implement scanner UI components"
```

---

### Task 7: Wire up App.tsx with CSS styles

**Files:**
- Create: `apps/scanner/ui/src/App.tsx`
- Create: `apps/scanner/ui/src/App.css`

- [ ] **Step 1: Create `App.tsx`**

```typescript
import { useState, useEffect, type FC } from 'react'
import MarketSelector from './components/MarketSelector'
import RulePicker from './components/RulePicker'
import ScanButton from './components/ScanButton'
import ScanResult from './components/ScanResult'
import { fetchRules, scanAll } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const App: FC = () => {
  const [source, setSource] = useState('tickflow')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRule, setSelectedRule] = useState('')
  const [scanning, setScanning] = useState(false)
  const [matched, setMatched] = useState<MatchedSymbol[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rulesLoading, setRulesLoading] = useState(true)

  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        if (data.length > 0) setSelectedRule(data[0].id)
      })
      .catch((e) => setError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleScan = async () => {
    if (!selectedRule) return
    setScanning(true)
    setError(null)
    setMatched([])
    try {
      const result = await scanAll({ source, ruleType: selectedRule })
      setMatched(result.matched)
    } catch (e) {
      setError(e instanceof Error ? e.message : '扫描失败')
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Scanner</h1>
        <p className="app-subtitle">交易扫描器</p>
      </header>
      <main className="app-main">
        <MarketSelector value={source} onChange={setSource} />
        <RulePicker
          rules={rules}
          selected={selectedRule}
          onSelect={setSelectedRule}
          loading={rulesLoading}
        />
        <ScanButton
          disabled={!selectedRule}
          scanning={scanning}
          onClick={handleScan}
        />
        <ScanResult matched={matched} scanning={scanning} error={error} />
      </main>
    </div>
  )
}

export default App
```

- [ ] **Step 2: Create `App.css`**

```css
:root {
  --bg: #0f1117;
  --surface: #1a1d27;
  --border: #2a2d3a;
  --text: #e4e6f0;
  --dim: #8b8fa3;
  --accent: #4f8cff;
  --accent-hover: #3a7aff;
  --success: #34d399;
  --error: #f87171;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}

.app {
  max-width: 640px;
  margin: 0 auto;
  padding: 24px 16px;
}

.app-header {
  margin-bottom: 24px;
}

.app-header h1 {
  font-size: 24px;
  font-weight: 700;
}

.app-subtitle {
  color: var(--dim);
  font-size: 14px;
  margin-top: 2px;
}

.app-main {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.section-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--dim);
  margin-bottom: 8px;
}

.label-hint {
  font-weight: 400;
  text-transform: none;
  letter-spacing: 0;
}

/* Market Selector */
.market-options {
  display: flex;
  gap: 8px;
}

.market-btn {
  flex: 1;
  padding: 10px 16px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s;
}

.market-btn:hover {
  border-color: var(--accent);
}

.market-btn.active {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  color: var(--accent);
}

/* Rule Picker */
.rule-list {
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}

.rule-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  cursor: pointer;
  border-bottom: 1px solid var(--border);
  transition: background 0.1s;
}

.rule-item:last-child {
  border-bottom: none;
}

.rule-item:hover {
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}

.rule-item.selected {
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}

.rule-item input[type="radio"] {
  accent-color: var(--accent);
}

.rule-name {
  flex: 1;
  font-size: 14px;
}

.rule-info {
  color: var(--dim);
  font-size: 14px;
  cursor: help;
}

.loading-text {
  color: var(--dim);
  font-size: 14px;
  padding: 8px 0;
}

/* Scan Button */
.scan-button-wrapper {
  padding: 4px 0;
}

.scan-button {
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--accent), #6366f1);
  color: white;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s;
}

.scan-button:hover:not(:disabled) {
  opacity: 0.9;
}

.scan-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Scan Result */
.scan-result {
  margin-top: 4px;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.result-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.result-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.result-symbol {
  font-weight: 500;
  font-size: 14px;
}

.result-name {
  color: var(--dim);
  font-size: 12px;
}

.result-evidence {
  display: flex;
  gap: 4px;
}

.evidence-tag {
  font-size: 11px;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
}

.error-message {
  padding: 12px 14px;
  background: color-mix(in srgb, var(--error) 15%, transparent);
  border: 1px solid var(--error);
  border-radius: 8px;
  color: var(--error);
  font-size: 14px;
}
```

- [ ] **Step 3: Verify full build**

Run: `cd apps/scanner/ui && pnpm build`
Expected: builds successfully to `apps/scanner/dist-public/`

- [ ] **Step 4: Verify typecheck**

Run: `cd apps/scanner/ui && pnpm typecheck`
Expected: No type errors

- [ ] **Step 5: Commit**

```bash
git add apps/scanner/ui/src/App.tsx apps/scanner/ui/src/App.css
git commit -m "feat: wire up App.tsx with CSS styles"
```

---

### Task 8: End-to-end verification

**Files:** None (verification only)

- [ ] **Step 1: Verify backend builds and tests pass**

Run: `pnpm --filter @hon/trading-agents/scanner build && pnpm --filter @hon/trading-agents/scanner test`
Expected: Build succeeds, all tests pass

- [ ] **Step 2: Verify frontend builds**

Run: `cd apps/scanner/ui && pnpm build`
Expected: Build succeeds to `apps/scanner/dist-public/`

- [ ] **Step 3: Quick smoke test — start server and hit endpoints**

```bash
# Start scanner in background
cd apps/scanner && TICKFLOW_API_KEY=test OKX_API_KEY=test OKX_SECRET_KEY=test OKX_PASSPHRASE=test node dist/index.cjs &
sleep 2

# Test new endpoints
curl http://localhost:3000/api/rules
curl -X POST http://localhost:3000/api/scan-all -H 'Content-Type: application/json' -d '{"source":"test","rules":[{"type":"volume_spike","params":{}}]}'

# Kill background server
kill %1
```

Expected: `/api/rules` returns JSON array of rules; `/api/scan-all` returns scan response

- [ ] **Step 4: Commit any final fixes**

```bash
git commit -am "chore: final fixes after end-to-end verification"
```
