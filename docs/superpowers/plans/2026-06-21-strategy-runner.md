# Strategy Runner 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 Strategy Runner——策略运行时框架，含 Indicator/Rule 分层、Continuous/One-shot 双模式、事件系统、生命周期状态机

**Architecture:** 单包 `@hon/edgeloop/strategy-runner`，内置 indicators/rules 子模块。通过 PgDataStore 获取 K 线数据，事件驱动策略评估，输出结构化结果（信号+指令+诊断）。Runner 仅提供市场基础设施数据（K 线/指标/持仓/订单），策略可自由 import 外部数据源（新闻/情绪/日历等）

**Tech Stack:** TypeScript, Fastify, Vitest, PgDataStore

**规范文档:** `docs/superpowers/specs/2026-06-21-strategy-runner-design.md`

---

### 项目脚手架

**目录:** `src/strategy-signal/strategy-runner/`

```
src/strategy-signal/strategy-runner/
├── src/
│   ├── server/
│   │   ├── index.ts              ← Fastify 入口
│   │   ├── runner-routes.ts      ← Continuous API
│   │   └── one-shot-routes.ts    ← One-shot API
│   ├── core/
│   │   ├── types.ts              ← 所有接口/类型
│   │   ├── registry.ts           ← 三注册表 (Strategy/Rule/Indicator)
│   │   ├── lifecycle.ts          ← 状态机
│   │   ├── event-bus.ts          ← 事件总线
│   │   ├── symbol-manager.ts     ← 标的绑定
│   │   └── context.ts            ← StrategyContext/RuleContext 实现
│   ├── data/
│   │   └── data-provider.ts      ← PgDataStore 封装
│   ├── output/
│   │   └── emitter.ts            ← 输出发射器
│   ├── indicators/
│   │   ├── types.ts              ← Indicator 接口
│   │   ├── registry.ts           ← indicatorRegistry
│   │   ├── index.ts              ← 注册所有内置指标
│   │   └── ta/                   ← 内置指标（7个）
│   │       ├── sma.ts
│   │       ├── ema.ts
│   │       ├── rsi.ts
│   │       ├── macd.ts
│   │       ├── bollinger.ts
│   │       ├── atr.ts
│   │       └── volume.ts
│   └── rules/
│       ├── types.ts              ← Rule 接口 + RuleContext
│       ├── registry.ts           ← ruleRegistry + registerRule
│       ├── index.ts              ← 注册所有内置规则
│       └── builtin/
│           └── rsi-oversold.ts   ← RSI 超卖规则
├── package.json
├── tsconfig.json
├── tsup.config.ts
└── vitest.config.ts
```

---

### Task 1: 项目脚手架

**Files:**
- Create: `src/strategy-signal/strategy-runner/package.json`
- Create: `src/strategy-signal/strategy-runner/tsconfig.json`
- Create: `src/strategy-signal/strategy-runner/tsup.config.ts`
- Create: `src/strategy-signal/strategy-runner/vitest.config.ts`
- Create: `src/strategy-signal/strategy-runner/.gitkeep` (占位)

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "@hon/edgeloop/strategy-runner",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "start": "node dist/index.cjs",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@hon/edgeloop-types": "workspace:*",
    "@hon/edgeloop/market-data": "workspace:*",
    "@hon/edgeloop/telemetry": "workspace:*",
    "dotenv": "^17.4.2",
    "fastify": "^5.3.2"
  },
  "devDependencies": {
    "@types/node": "^22.19.20",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

- [ ] **Step 2: 创建 tsconfig.json**

```json
{
  "extends": "../../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": ".",
    "ignoreDeprecations": "6.0"
  },
  "include": ["server", "core", "data", "output", "indicators", "rules"]
}
```

- [ ] **Step 3: 创建 tsup.config.ts**

```typescript
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['server/index.ts'],
  format: ['cjs', 'esm'],
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

- [ ] **Step 4: 创建 vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['**/*.test.ts'],
    exclude: ['**/*.integration.test.ts'],
  },
})
```

- [ ] **Step 5: 安装依赖**

```bash
pnpm --filter @hon/edgeloop/strategy-runner install
```

Expected: 安装成功，无错误

- [ ] **Step 6: Commit**

```bash
git add src/strategy-signal/strategy-runner/package.json \
        src/strategy-signal/strategy-runner/tsconfig.json \
        src/strategy-signal/strategy-runner/tsup.config.ts \
        src/strategy-signal/strategy-runner/vitest.config.ts
git commit -m "feat(strategy-runner): scaffold project structure"
```

---

### Task 2: 核心类型定义

**Files:**
- Create: `src/strategy-signal/strategy-runner/core/types.ts`
- Create: `src/strategy-signal/strategy-runner/core/types.test.ts`

- [ ] **Step 1: 编写测试——类型编译检查**

```typescript
// core/types.test.ts
import { describe, it, expect } from 'vitest'
import type { Strategy, StrategyContext, CandleEvent, Instruction, StrategyOutput } from './types'

describe('core types', () => {
  it('Strategy 接口编译通过（类型级测试）', () => {
    const s: Strategy = {
      id: 'test',
      name: 'Test',
      description: 'Test strategy',
      requiredSymbols: 'single',
      subscriptions: [{ type: 'candle', historyDepth: 50 }],
      onEvent(_event, _ctx) { return undefined },
    }
    expect(s.id).toBe('test')
    expect(s.requiredSymbols).toBe('single')
  })

  it('Instruction 幂等键格式正确', () => {
    const inst: Instruction = {
      type: 'BUY',
      symbol: 'OKX:BTC/USDT',
      qty: 0.01,
      reason: 'RSI oversold',
      urgency: 'normal',
      idempotencyKey: 'mean-revert:BUY:OKX:BTC/USDT:candle_1700000000000',
    }
    expect(inst.idempotencyKey).toContain(':BUY:')
  })

  it('StrategyOutput 元信息的 sequence 从 1 开始', () => {
    const out: StrategyOutput = {
      signals: [],
      instructions: [],
      diagnostics: [],
      metadata: {
        strategyId: 'test',
        triggerEvent: 'candle',
        symbol: 'BTC/USDT',
        evaluationDurationMs: 12,
        timestamp: Date.now(),
        traceId: 'trace-001',
        sequence: 1,
      },
    }
    expect(out.metadata.sequence).toBe(1)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- --reporter=verbose
```

Expected: 类型错误——类型尚未定义

- [ ] **Step 3: 编写核心类型定义**

```typescript
// core/types.ts
import type { Candle } from '@hon/edgeloop-types'

// ── 策略契约 ──

export interface Strategy {
  id: string
  name: string
  description: string
  requiredSymbols: 'single' | 'multi'
  subscriptions: EventSubscription[]
  onEvent(event: StrategyEvent, context: StrategyContext): void | Instruction | Instruction[]
  onActivate?(): Promise<void>
  onPause?(): Promise<void>
  onResume?(): Promise<void>
  onStop?(): Promise<void>
}

// ── 事件系统 ──

export type StrategyEventType = 'candle' | 'signal' | 'order_update' | 'position_update' | 'timer' | 'custom'

export interface EventSubscription {
  type: StrategyEventType
  interval?: string
  historyDepth?: number
}

export type StrategyEvent = CandleEvent | TimerEvent

export interface CandleEvent {
  type: 'candle'
  symbol: string
  interval: string
  candle: Candle
  history: Candle[]
}

export interface TimerEvent {
  type: 'timer'
  interval: string
  tick: number
}

// ── 运行输出 ──

export interface StrategyOutput {
  signals: SignalAssessment[]
  instructions: Instruction[]
  diagnostics: DiagnosticEntry[]
  metadata: OutputMetadata
}

export interface SignalAssessment {
  ruleId: string
  ruleName: string
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  confidence: number
  evidence: string
  params: Record<string, unknown>
  evaluatedAt: number
}

export interface Instruction {
  type: 'BUY' | 'SELL' | 'CLOSE' | 'CANCEL'
  symbol: string
  qty?: number
  price?: number
  reason: string
  urgency: 'immediate' | 'normal' | 'passive'
  idempotencyKey: string
}

export interface DiagnosticEntry {
  level: 'info' | 'warn' | 'error'
  code: string
  message: string
  timestamp: number
}

export interface OutputMetadata {
  strategyId: string
  triggerEvent: StrategyEventType
  symbol: string
  evaluationDurationMs: number
  timestamp: number
  traceId: string
  sequence: number
}

// ── 策略状态 ──

export type StrategyStatus = 'registered' | 'active' | 'paused' | 'stopped' | 'error'

export interface StrategyErrorPolicy {
  maxConsecutiveErrors: number
  minRecoveryIntervalMs: number
}

// ── Runner Context ──

export interface StrategyContext {
  symbol: string
  strategyId: string
  getState<T = unknown>(): T | undefined
  setState<T = unknown>(state: T): void
  getSharedData<T = unknown>(key: string): T | undefined
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null
}

export interface IndicatorResult {
  indicatorId: string
  values: number[]
  latest: number
}

export interface RuleJudgement {
  ruleId: string
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  confidence: number
  evidence: string
  params: Record<string, unknown>
  timestamp: number
}

// ── One-shot API ──

export interface OneShotRequest {
  ruleIds: string[]
  symbols: string[]
  interval: string
  from: number
  to: number
  params?: Record<string, Record<string, unknown>>
}

export interface OneShotResult {
  matched: OneShotMatchedSymbol[]
  durationMs: number
}

export interface OneShotMatchedSymbol {
  symbol: string
  signals: SignalAssessment[]
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- --reporter=verbose
```

Expected: 类型编译通过，断言通过

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/core/types.ts \
        src/strategy-signal/strategy-runner/core/types.test.ts
git commit -m "feat(strategy-runner): define core types (Strategy, Events, Output, Context)"
```

---

### Task 3: Indicator 接口 + SMA 指标

**Files:**
- Create: `src/strategy-signal/strategy-runner/indicators/types.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/sma.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/sma.test.ts`

- [ ] **Step 1: 编写 SMA 测试**

```typescript
// indicators/ta/sma.test.ts
import { describe, it, expect } from 'vitest'
import { smaIndicator } from './sma'
import type { Candle } from '@hon/edgeloop-types'

function makeCandle(close: number): Candle {
  return {
    open: close - 1, high: close + 1, low: close - 2, close,
    volume: 1000, timestamp: 0, interval: '1h' as any,
  } as Candle
}

describe('SMA Indicator', () => {
  it('计算 3 周期 SMA', () => {
    const candles = [makeCandle(10), makeCandle(20), makeCandle(30)]
    const result = smaIndicator.compute(candles, { period: 3 })
    expect(result.values).toHaveLength(1)  // 前 period-1 根无值
    expect(result.latest).toBeCloseTo(20, 5)
  })

  it('不足 period 时返回空数组', () => {
    const candles = [makeCandle(10), makeCandle(20)]
    const result = smaIndicator.compute(candles, { period: 5 })
    expect(result.values).toHaveLength(0)
    expect(result.latest).toBeNaN()
  })

  it('5 周期 SMA 正确计算', () => {
    const candles = [1, 2, 3, 4, 5].map(makeCandle)
    const result = smaIndicator.compute(candles, { period: 5 })
    expect(result.latest).toBeCloseTo(3, 5)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/sma.test.ts --reporter=verbose
```

Expected: FAIL——`smaIndicator` 未定义

- [ ] **Step 3: 定义 Indicator 接口 + 实现 SMA**

```typescript
// indicators/types.ts
import type { Candle } from '@hon/edgeloop-types'
import type { IndicatorResult } from '../../core/types'

/**
 * Indicator 接口——纯计算，接收 K 线，返回数值序列，不做判断。
 */
export interface Indicator {
  id: string
  name: string
  description: string
  compute(candles: Candle[], params: Record<string, unknown>): IndicatorResult
}
```

```typescript
// indicators/ta/sma.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const smaIndicator: Indicator = {
  id: 'sma',
  name: '简单移动平均',
  description: 'SMA(close, period)',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const values: number[] = []

    for (let i = 0; i < candles.length; i++) {
      if (i < period - 1) continue
      let sum = 0
      for (let j = i - period + 1; j <= i; j++) {
        sum += candles[j].close
      }
      values.push(sum / period)
    }

    return {
      indicatorId: 'sma',
      values,
      latest: values.length > 0 ? values[values.length - 1] : NaN,
    }
  },
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/sma.test.ts --reporter=verbose
```

Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/indicators/types.ts \
        src/strategy-signal/strategy-runner/indicators/ta/sma.ts \
        src/strategy-signal/strategy-runner/indicators/ta/sma.test.ts
git commit -m "feat(strategy-runner): add Indicator interface + SMA implementation"
```

---

### Task 4: RSI 指标

**Files:**
- Create: `src/strategy-signal/strategy-runner/indicators/ta/rsi.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/rsi.test.ts`

- [ ] **Step 1: 编写 RSI 测试**

```typescript
// indicators/ta/rsi.test.ts
import { describe, it, expect } from 'vitest'
import { rsiIndicator } from './rsi'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('RSI Indicator', () => {
  it('全部上涨时 RSI ≈ 100', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 + i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeGreaterThan(90)
  })

  it('全部下跌时 RSI ≈ 0', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 - i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeLessThan(10)
  })

  it('不足 period+1 时返回空', () => {
    const candles = Array.from({ length: 14 }, (_, i) => mc(100 + i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.values).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/rsi.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 RSI**

```typescript
// indicators/ta/rsi.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const rsiIndicator: Indicator = {
  id: 'rsi',
  name: '相对强弱指标',
  description: 'RSI(close, period=14)',
  compute(candles, params) {
    const period = (params.period as number) ?? 14
    const values: number[] = []

    if (candles.length < period + 1) {
      return { indicatorId: 'rsi', values, latest: NaN }
    }

    // 初始平均增益/损失
    let avgGain = 0, avgLoss = 0
    for (let i = 1; i <= period; i++) {
      const diff = candles[i].close - candles[i - 1].close
      if (diff > 0) avgGain += diff
      else avgLoss -= diff
    }
    avgGain /= period
    avgLoss /= period

    const rsiValue = 100 - 100 / (1 + avgGain / (avgLoss || 1e-10))
    values.push(rsiValue)

    // Wilder 平滑
    for (let i = period + 1; i < candles.length; i++) {
      const diff = candles[i].close - candles[i - 1].close
      const gain = diff > 0 ? diff : 0
      const loss = diff < 0 ? -diff : 0
      avgGain = (avgGain * (period - 1) + gain) / period
      avgLoss = (avgLoss * (period - 1) + loss) / period
      values.push(100 - 100 / (1 + avgGain / (avgLoss || 1e-10)))
    }

    return {
      indicatorId: 'rsi',
      values,
      latest: values[values.length - 1],
    }
  },
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/rsi.test.ts --reporter=verbose
```

Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/indicators/ta/rsi.ts \
        src/strategy-signal/strategy-runner/indicators/ta/rsi.test.ts
git commit -m "feat(strategy-runner): add RSI indicator"
```

---

### Task 5: MACD 指标

**Files:**
- Create: `src/strategy-signal/strategy-runner/indicators/ta/macd.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/macd.test.ts`

- [ ] **Step 1: 编写 MACD 测试**

```typescript
// indicators/ta/macd.test.ts
import { describe, it, expect } from 'vitest'
import { macdIndicator } from './macd'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('MACD Indicator', () => {
  it('足够数据时返回 values', () => {
    const candles = Array.from({ length: 35 }, (_, i) => mc(100 + Math.sin(i * 0.1) * 5))
    const result = macdIndicator.compute(candles, { fast: 12, slow: 26, signal: 9 })
    expect(result.values.length).toBeGreaterThan(0)
    expect(typeof result.latest).toBe('number')
    expect(!isNaN(result.latest)).toBe(true)
  })

  it('不足数据时返回空', () => {
    const candles = Array.from({ length: 25 }, (_, i) => mc(100))
    const result = macdIndicator.compute(candles, { fast: 12, slow: 26, signal: 9 })
    expect(result.values).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/macd.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 MACD**

```typescript
// indicators/ta/macd.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1)
  const result: number[] = [data[0]]
  for (let i = 1; i < data.length; i++) {
    result.push(data[i] * k + result[i - 1] * (1 - k))
  }
  return result
}

export const macdIndicator: Indicator = {
  id: 'macd',
  name: 'MACD',
  description: 'MACD(fast=12, slow=26, signal=9) — DIF/DEA/柱',
  compute(candles, params) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const closes = candles.map(c => c.close)

    if (closes.length < slow + signal) {
      return { indicatorId: 'macd', values: [], latest: NaN }
    }

    const emaFast = ema(closes, fast)
    const emaSlow = ema(closes, slow)

    const dif: number[] = []
    for (let i = 0; i < closes.length; i++) {
      dif.push(emaFast[i] - emaSlow[i])
    }

    const dea = ema(dif, signal)
    const histogram: number[] = []
    for (let i = 0; i < dif.length; i++) {
      histogram.push((dif[i] - (dea[i] ?? dea[dea.length - 1])) * 2)
    }

    return {
      indicatorId: 'macd',
      values: histogram,
      latest: histogram[histogram.length - 1],
    }
  },
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/macd.test.ts --reporter=verbose
```

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/indicators/ta/macd.ts \
        src/strategy-signal/strategy-runner/indicators/ta/macd.test.ts
git commit -m "feat(strategy-runner): add MACD indicator"
```

---

### Task 6: 布林带 + EMA + ATR + Volume 指标

**Files:**
- Create: `src/strategy-signal/strategy-runner/indicators/ta/bollinger.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/bollinger.test.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/ema.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/atr.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/volume.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/ta/all.test.ts`

- [ ] **Step 1: 编写集成测试（覆盖 4 个指标）**

```typescript
// indicators/ta/all.test.ts
import { describe, it, expect } from 'vitest'
import { bollingerIndicator } from './bollinger'
import { emaIndicator } from './ema'
import { atrIndicator } from './atr'
import { volumeIndicator } from './volume'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number, high?: number, low?: number, volume?: number): Candle {
  return {
    open: close - 0.5, high: high ?? close + 0.5, low: low ?? close - 0.5,
    close, volume: volume ?? 1000, timestamp: 0, interval: '1h' as any,
  } as Candle
}

describe('Bollinger', () => {
  it('足够数据时返回上轨/中轨/下轨', () => {
    const candles = Array.from({ length: 21 }, (_, i) => mc(100 + i * 0.1))
    const result = bollingerIndicator.compute(candles, { period: 20, stddev: 2 })
    expect(result.values.length).toBe(1)  // 上轨
    expect(result.latest).toBeGreaterThan(100)
  })
})

describe('EMA', () => {
  it('10 周期 EMA 计算正确', () => {
    const closes = [22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
    const candles = closes.map(c => mc(c))
    const result = emaIndicator.compute(candles, { period: 10 })
    expect(result.values.length).toBe(closes.length)
    expect(result.latest).toBeGreaterThan(25)
  })
})

describe('ATR', () => {
  it('14 周期 ATR > 0', () => {
    const candles = Array.from({ length: 15 }, (_, i) => mc(100, 102 + i, 98 - i))
    const result = atrIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeGreaterThan(0)
  })
})

describe('Volume', () => {
  it('成交量比率 > 0', () => {
    const candles = Array.from({ length: 20 }, (_, i) => mc(100, 101, 99, 1000 + i * 100))
    const result = volumeIndicator.compute(candles, { period: 10 })
    expect(result.latest).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/all.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 4 个指标**

```typescript
// indicators/ta/ema.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const emaIndicator: Indicator = {
  id: 'ema',
  name: '指数移动平均',
  description: 'EMA(close, period)',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const k = 2 / (period + 1)
    const values: number[] = [candles[0]?.close ?? 0]

    for (let i = 1; i < candles.length; i++) {
      values.push(candles[i].close * k + values[i - 1] * (1 - k))
    }
    return { indicatorId: 'ema', values, latest: values[values.length - 1] }
  },
}
```

```typescript
// indicators/ta/bollinger.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const bollingerIndicator: Indicator = {
  id: 'bollinger',
  name: '布林带',
  description: 'Bollinger(period=20, stddev=2) — 上轨值',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const stddevMul = (params.stddev as number) ?? 2
    const values: number[] = []

    for (let i = period - 1; i < candles.length; i++) {
      const slice = candles.slice(i - period + 1, i + 1)
      const mean = slice.reduce((s, c) => s + c.close, 0) / period
      const variance = slice.reduce((s, c) => s + (c.close - mean) ** 2, 0) / period
      values.push(mean + stddevMul * Math.sqrt(variance))
    }
    return { indicatorId: 'bollinger', values, latest: values[values.length - 1] ?? NaN }
  },
}
```

```typescript
// indicators/ta/atr.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const atrIndicator: Indicator = {
  id: 'atr',
  name: '平均真实波幅',
  description: 'ATR(period=14)',
  compute(candles, params) {
    const period = (params.period as number) ?? 14
    const trs: number[] = []

    for (let i = 1; i < candles.length; i++) {
      const prev = candles[i - 1]
      const curr = candles[i]
      trs.push(Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close)))
    }

    if (trs.length < period) return { indicatorId: 'atr', values: [], latest: NaN }

    const values: number[] = [trs.slice(0, period).reduce((s, v) => s + v, 0) / period]
    for (let i = period; i < trs.length; i++) {
      values.push((values[values.length - 1] * (period - 1) + trs[i]) / period)
    }
    return { indicatorId: 'atr', values, latest: values[values.length - 1] }
  },
}
```

```typescript
// indicators/ta/volume.ts
import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const volumeIndicator: Indicator = {
  id: 'volume',
  name: '成交量统计',
  description: 'Volume SMA + 相对变化率',
  compute(candles, params) {
    const period = (params.period as number) ?? 10
    const values: number[] = []

    for (let i = period - 1; i < candles.length; i++) {
      const avg = candles.slice(i - period + 1, i + 1).reduce((s, c) => s + c.volume, 0) / period
      values.push(candles[i].volume / (avg || 1))
    }
    return { indicatorId: 'volume', values, latest: values[values.length - 1] ?? NaN }
  },
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/ta/all.test.ts --reporter=verbose
```

Expected: PASS (4 describe blocks, ~4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/indicators/ta/ema.ts \
        src/strategy-signal/strategy-runner/indicators/ta/bollinger.ts \
        src/strategy-signal/strategy-runner/indicators/ta/atr.ts \
        src/strategy-signal/strategy-runner/indicators/ta/volume.ts \
        src/strategy-signal/strategy-runner/indicators/ta/all.test.ts
git commit -m "feat(strategy-runner): add EMA, Bollinger, ATR, Volume indicators"
```

---

### Task 7: Indicator 注册表

**Files:**
- Create: `src/strategy-signal/strategy-runner/indicators/registry.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/index.ts`
- Create: `src/strategy-signal/strategy-runner/indicators/registry.test.ts`

- [ ] **Step 1: 编写注册表测试**

```typescript
// indicators/registry.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { indicatorRegistry, registerIndicator, getIndicator } from './registry'
import type { Indicator } from './types'

beforeEach(() => { indicatorRegistry.clear() })

describe('indicatorRegistry', () => {
  const mockInd: Indicator = {
    id: 'test-ind',
    name: 'Test',
    description: '',
    compute: () => ({ indicatorId: 'test-ind', values: [1], latest: 1 }),
  }

  it('注册并查找 indicator', () => {
    registerIndicator(mockInd)
    expect(getIndicator('test-ind')).toBe(mockInd)
  })

  it('重复注册抛错', () => {
    registerIndicator(mockInd)
    expect(() => registerIndicator(mockInd)).toThrow('already registered')
  })

  it('查找未注册的抛错', () => {
    expect(() => getIndicator('unknown')).toThrow('Unknown indicator')
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/registry.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现注册表 + 注册所有内置指标**

```typescript
// indicators/registry.ts
import type { Indicator } from './types'

export const indicatorRegistry = new Map<string, Indicator>()

export function registerIndicator(indicator: Indicator): void {
  if (indicatorRegistry.has(indicator.id)) {
    throw new Error(`Indicator "${indicator.id}" is already registered`)
  }
  indicatorRegistry.set(indicator.id, indicator)
}

export function getIndicator(id: string): Indicator {
  const ind = indicatorRegistry.get(id)
  if (!ind) throw new Error(`Unknown indicator: "${id}"`)
  return ind
}
```

```typescript
// indicators/index.ts
import { registerIndicator } from './registry'
import { smaIndicator } from './ta/sma'
import { emaIndicator } from './ta/ema'
import { rsiIndicator } from './ta/rsi'
import { macdIndicator } from './ta/macd'
import { bollingerIndicator } from './ta/bollinger'
import { atrIndicator } from './ta/atr'
import { volumeIndicator } from './ta/volume'

export function registerBuiltinIndicators(): void {
  registerIndicator(smaIndicator)
  registerIndicator(emaIndicator)
  registerIndicator(rsiIndicator)
  registerIndicator(macdIndicator)
  registerIndicator(bollingerIndicator)
  registerIndicator(atrIndicator)
  registerIndicator(volumeIndicator)
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- indicators/registry.test.ts --reporter=verbose
```

Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/indicators/registry.ts \
        src/strategy-signal/strategy-runner/indicators/index.ts \
        src/strategy-signal/strategy-runner/indicators/registry.test.ts
git commit -m "feat(strategy-runner): add indicator registry with all 7 built-in indicators"
```

---

### Task 8: Rule 接口 + 注册表 + 内置规则

**Files:**
- Create: `src/strategy-signal/strategy-runner/rules/types.ts`
- Create: `src/strategy-signal/strategy-runner/rules/registry.ts`
- Create: `src/strategy-signal/strategy-runner/rules/index.ts`
- Create: `src/strategy-signal/strategy-runner/rules/builtin/rsi-oversold.ts`
- Create: `src/strategy-signal/strategy-runner/rules/builtin/rsi-oversold.test.ts`

- [ ] **Step 1: 编写 RSI Oversold 规则测试**

```typescript
// rules/builtin/rsi-oversold.test.ts
import { describe, it, expect } from 'vitest'
import { rsiOversoldRule } from './rsi-oversold'
import type { Candle } from '@hon/edgeloop-types'
import { rsiIndicator } from '../../../indicators/ta/rsi'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

// 模拟 RuleContext
function makeCtx() {
  return {
    compute(id: string, candles: Candle[], params: Record<string, unknown>) {
      if (id === 'rsi') return rsiIndicator.compute(candles, params)
      throw new Error(`Unknown indicator: ${id}`)
    },
  }
}

describe('rsi-oversold rule', () => {
  it('RSI < 30 时返回 LONG signal', () => {
    // 连续下跌 16 根 → RSI 应极低
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 - i * 2))
    const result = rsiOversoldRule.evaluate(candles, { period: 14, threshold: 30 }, makeCtx())
    expect(result).not.toBeNull()
    expect(result!.verdict).toBe('LONG')
    expect(result!.confidence).toBeGreaterThan(0.5)
  })

  it('RSI > 30 时返回 null', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 + Math.random() * 10))
    const result = rsiOversoldRule.evaluate(candles, { period: 14, threshold: 30 }, makeCtx())
    expect(result).toBeNull()
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- rules/builtin/rsi-oversold.test.ts --reporter=verbose
```

- [ ] **Step 3: 定义 Rule 类型 + 注册表 + 实现 RSI Oversold**

```typescript
// rules/types.ts
import type { Candle } from '@hon/edgeloop-types'
import type { IndicatorResult, RuleJudgement } from '../../core/types'

export interface RuleContext {
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
}

export interface Rule {
  id: string
  name: string
  description: string
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null
}
```

```typescript
// rules/registry.ts
import type { Rule } from './types'

export const ruleRegistry = new Map<string, Rule>()

export function registerRule(rule: Rule): void {
  if (ruleRegistry.has(rule.id)) {
    throw new Error(`Rule "${rule.id}" is already registered`)
  }
  ruleRegistry.set(rule.id, rule)
}

export function getRule(id: string): Rule {
  const rule = ruleRegistry.get(id)
  if (!rule) throw new Error(`Unknown rule: "${id}"`)
  return rule
}
```

```typescript
// rules/builtin/rsi-oversold.ts
import type { Rule } from '../types'

export const rsiOversoldRule: Rule = {
  id: 'rsi-oversold',
  name: 'RSI 超卖',
  description: 'RSI 低于阈值时触发超卖信号',
  evaluate(candles, params, ctx) {
    const threshold = (params.threshold as number) ?? 30
    const period = (params.period as number) ?? 14
    const result = ctx.compute('rsi', candles, { period })
    if (isNaN(result.latest)) return null
    if (result.latest < threshold) {
      return {
        ruleId: 'rsi-oversold',
        verdict: 'LONG',
        confidence: Math.min(1, (threshold - result.latest) / threshold + 0.5),
        evidence: `RSI=${result.latest.toFixed(1)}，低于阈值 ${threshold}`,
        params: { period, threshold },
        timestamp: Date.now(),
      }
    }
    return null
  },
}
```

```typescript
// rules/index.ts
import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'

export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- rules/builtin/rsi-oversold.test.ts --reporter=verbose
```

Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/rules/types.ts \
        src/strategy-signal/strategy-runner/rules/registry.ts \
        src/strategy-signal/strategy-runner/rules/index.ts \
        src/strategy-signal/strategy-runner/rules/builtin/rsi-oversold.ts \
        src/strategy-signal/strategy-runner/rules/builtin/rsi-oversold.test.ts
git commit -m "feat(strategy-runner): add Rule interface, registry, and rsi-oversold built-in rule"
```

---

### Task 9: 策略注册表 + 标的绑定 + 状态机

**Files:**
- Create: `src/strategy-signal/strategy-runner/core/registry.ts`
- Create: `src/strategy-signal/strategy-runner/core/symbol-manager.ts`
- Create: `src/strategy-signal/strategy-runner/core/lifecycle.ts`
- Create: `src/strategy-signal/strategy-runner/core/core.test.ts`

- [ ] **Step 1: 编写核心模块测试**

```typescript
// core/core.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import {
  strategyRegistry,
  registerStrategy,
  unregisterStrategy,
  getStrategy,
} from './registry'
import { createSymbolManager, type SymbolManager } from './symbol-manager'
import { createLifecycle, type StrategyLifecycle } from './lifecycle'
import type { Strategy, StrategyStatus } from './types'

function mockStrategy(id: string, requiredSymbols: 'single' | 'multi' = 'single'): Strategy {
  return {
    id, name: id, description: '', requiredSymbols,
    subscriptions: [{ type: 'candle' }],
    onEvent() { return undefined },
  }
}

describe('Strategy Registry', () => {
  beforeEach(() => { strategyRegistry.clear() })

  it('注册并查找策略', () => {
    const s = mockStrategy('test')
    registerStrategy(s)
    expect(getStrategy('test')).toBe(s)
  })

  it('重复注册抛错', () => {
    registerStrategy(mockStrategy('test'))
    expect(() => registerStrategy(mockStrategy('test'))).toThrow('already registered')
  })

  it('注销策略', () => {
    registerStrategy(mockStrategy('test'))
    unregisterStrategy('test')
    expect(getStrategy('test')).toBeUndefined()
  })
})

describe('Symbol Manager', () => {
  let sm: SymbolManager
  beforeEach(() => { sm = createSymbolManager() })

  it('attach 绑定标的', () => {
    sm.attach('test', ['BTC/USDT', 'ETH/USDT'])
    expect(sm.getSymbols('test')).toEqual(['BTC/USDT', 'ETH/USDT'])
  })

  it('updateSymbols 全量替换', () => {
    sm.attach('test', ['BTC/USDT'])
    sm.updateSymbols('test', ['ETH/USDT', 'SOL/USDT'])
    expect(sm.getSymbols('test')).toEqual(['ETH/USDT', 'SOL/USDT'])
  })
})

describe('Strategy Lifecycle', () => {
  let lc: StrategyLifecycle
  beforeEach(() => { lc = createLifecycle() })

  it('初始状态为 registered', () => {
    lc.register('test')
    expect(lc.getStatus('test')).toBe('registered')
  })

  it('registered → active（满足标的条件）', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 2 })
    expect(lc.getStatus('test')).toBe('active')
  })

  it('标的不足时拒绝激活', async () => {
    lc.register('test')
    await expect(
      lc.activate({ strategyId: 'test', requiredSymbols: 'multi', symbolCount: 0 })
    ).rejects.toThrow('symbols')
  })

  it('active → paused → active → stopped', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 1 })
    await lc.pause('test')
    expect(lc.getStatus('test')).toBe('paused')
    await lc.resume('test')
    expect(lc.getStatus('test')).toBe('active')
    await lc.stop('test')
    expect(lc.getStatus('test')).toBe('stopped')
  })

  it('连续错误超限后自动 stop', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 1 })
    lc.recordError('test') // 1
    lc.recordError('test') // 2
    lc.recordError('test') // 3 → 超限
    expect(lc.getStatus('test')).toBe('stop')
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- core/core.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现三个模块**

```typescript
// core/registry.ts
import type { Strategy } from './types'

export const strategyRegistry = new Map<string, Strategy>()

export function registerStrategy(strategy: Strategy): void {
  if (strategyRegistry.has(strategy.id)) {
    throw new Error(`Strategy "${strategy.id}" is already registered`)
  }
  strategyRegistry.set(strategy.id, strategy)
}

export function unregisterStrategy(id: string): void {
  strategyRegistry.delete(id)
}

export function getStrategy(id: string): Strategy | undefined {
  return strategyRegistry.get(id)
}

export function listStrategies(): Strategy[] {
  return [...strategyRegistry.values()]
}
```

```typescript
// core/symbol-manager.ts
export interface SymbolManager {
  attach(strategyId: string, symbols: string[]): void
  updateSymbols(strategyId: string, symbols: string[]): void
  getSymbols(strategyId: string): string[]
}

export function createSymbolManager(): SymbolManager {
  const map = new Map<string, string[]>()

  return {
    attach(id, symbols) {
      const existing = map.get(id) ?? []
      map.set(id, [...new Set([...existing, ...symbols])])
    },
    updateSymbols(id, symbols) {
      map.set(id, [...symbols])
    },
    getSymbols(id) {
      return map.get(id) ?? []
    },
  }
}
```

```typescript
// core/lifecycle.ts
import type { StrategyStatus } from './types'

interface ActivateCheck {
  strategyId: string
  requiredSymbols: 'single' | 'multi'
  symbolCount: number
}

export interface StrategyLifecycle {
  register(id: string): void
  activate(check: ActivateCheck): Promise<void>
  pause(id: string): Promise<void>
  resume(id: string): Promise<void>
  stop(id: string): Promise<void>
  getStatus(id: string): StrategyStatus
  recordError(id: string): void
  resetErrors(id: string): void
}

export function createLifecycle(opts?: { maxConsecutiveErrors?: number }): StrategyLifecycle {
  const statuses = new Map<string, StrategyStatus>()
  const errorCounts = new Map<string, number>()
  const maxErrors = opts?.maxConsecutiveErrors ?? 3

  return {
    register(id) {
      statuses.set(id, 'registered')
      errorCounts.set(id, 0)
    },

    async activate(check) {
      const { strategyId, requiredSymbols, symbolCount } = check
      if (requiredSymbols === 'single' && symbolCount < 1) {
        throw new Error(`Strategy "${strategyId}" requires at least 1 symbol, got ${symbolCount}`)
      }
      if (requiredSymbols === 'multi' && symbolCount < 1) {
        throw new Error(`Strategy "${strategyId}" requires at least 1 symbol, got ${symbolCount}`)
      }
      statuses.set(strategyId, 'active')
      errorCounts.set(strategyId, 0)
    },

    async pause(id) {
      const s = statuses.get(id)
      if (s === 'active' || s === 'error') {
        statuses.set(id, 'paused')
      }
    },

    async resume(id) {
      if (statuses.get(id) === 'paused') {
        statuses.set(id, 'active')
        errorCounts.set(id, 0)
      }
    },

    async stop(id) {
      statuses.set(id, 'stopped')
    },

    getStatus(id) {
      return statuses.get(id) ?? 'stopped'
    },

    recordError(id) {
      const count = (errorCounts.get(id) ?? 0) + 1
      errorCounts.set(id, count)
      statuses.set(id, 'error')
      if (count >= maxErrors) {
        statuses.set(id, 'stopped')
      }
    },

    resetErrors(id) {
      errorCounts.set(id, 0)
    },
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- core/core.test.ts --reporter=verbose
```

Expected: PASS (~10 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/core/registry.ts \
        src/strategy-signal/strategy-runner/core/symbol-manager.ts \
        src/strategy-signal/strategy-runner/core/lifecycle.ts \
        src/strategy-signal/strategy-runner/core/core.test.ts
git commit -m "feat(strategy-runner): add strategy registry, symbol manager, and lifecycle state machine"
```

---

### Task 10: StrategyContext 实现 + Event Bus

**Files:**
- Create: `src/strategy-signal/strategy-runner/core/context.ts`
- Create: `src/strategy-signal/strategy-runner/core/event-bus.ts`
- Create: `src/strategy-signal/strategy-runner/core/context.test.ts`

- [ ] **Step 1: 编写 Context 测试**

```typescript
// core/context.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { createStrategyContext, createRuleContext } from './context'
import type { StrategyContext } from './types'
import { indicatorRegistry, getIndicator, registerIndicator } from '../indicators/registry'
import type { Indicator } from '../indicators/types'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('StrategyContext', () => {
  let ctx: StrategyContext

  beforeEach(() => {
    indicatorRegistry.clear()
    const mockInd: Indicator = {
      id: 'test-ind',
      name: 'Test',
      description: '',
      compute: (candles) => ({
        indicatorId: 'test-ind',
        values: candles.map(c => c.close),
        latest: candles[candles.length - 1]?.close ?? NaN,
      }),
    }
    registerIndicator(mockInd)

    ctx = createStrategyContext({
      strategyId: 'test-strat',
      symbol: 'BTC/USDT',
    })
  })

  it('getState / setState 持久化状态', () => {
    expect(ctx.getState()).toBeUndefined()
    ctx.setState({ lastPrice: 50000 })
    expect(ctx.getState()).toEqual({ lastPrice: 50000 })
  })

  it('compute() 调 indicator 返回结果', () => {
    const candles = [mc(100), mc(110), mc(120)]
    const result = ctx.compute('test-ind', candles, {})
    expect(result.latest).toBe(120)
    expect(result.values).toEqual([100, 110, 120])
  })

  it('symbol 正确', () => {
    expect(ctx.symbol).toBe('BTC/USDT')
  })

  it('strategyId 正确', () => {
    expect(ctx.strategyId).toBe('test-strat')
  })
})

describe('RuleContext', () => {
  beforeEach(() => {
    indicatorRegistry.clear()
    const mockInd: Indicator = {
      id: 'mock',
      name: 'Mock',
      description: '',
      compute: () => ({ indicatorId: 'mock', values: [42], latest: 42 }),
    }
    registerIndicator(mockInd)
  })

  it('compute() 调 indicator', () => {
    const rctx = createRuleContext()
    const result = rctx.compute('mock', [], {})
    expect(result.latest).toBe(42)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- core/context.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 StrategyContext + RuleContext**

```typescript
// core/context.ts
import type { Candle } from '@hon/edgeloop-types'
import type { StrategyContext, IndicatorResult, RuleJudgement } from './types'
import type { RuleContext } from '../rules/types'
import { getIndicator } from '../indicators/registry'
import { getRule } from '../rules/registry'

interface ContextState {
  strategyId: string
  symbol: string
  state: Map<string, unknown>
  sharedData: Map<string, unknown>
}

export function createStrategyContext(opts: {
  strategyId: string
  symbol: string
  sharedData?: Map<string, unknown>
}): StrategyContext {
  const state = new Map<string, unknown>()
  const sharedData = opts.sharedData ?? new Map()

  const computeFn = (indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult => {
    const ind = getIndicator(indicatorId)
    return ind.compute(candles, params)
  }

  return {
    symbol: opts.symbol,
    strategyId: opts.strategyId,

    getState<T>() {
      return state.get('_strategy_state') as T | undefined
    },

    setState<T>(s: T) {
      state.set('_strategy_state', s)
    },

    getSharedData<T>(key: string) {
      return sharedData.get(key) as T | undefined
    },

    compute: computeFn,

    evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null {
      const rule = getRule(ruleId)
      const rctx = createRuleContext()
      return rule.evaluate(candles, params, rctx)
    },
  }
}

export function createRuleContext(): RuleContext {
  return {
    compute(indicatorId, candles, params) {
      const ind = getIndicator(indicatorId)
      return ind.compute(candles, params)
    },
  }
}
```

```typescript
// core/event-bus.ts
import type { StrategyEvent, EventSubscription } from './types'

export interface EventBus {
  subscribe(strategyId: string, subscriptions: EventSubscription[], symbols: string[]): void
  unsubscribe(strategyId: string): void
  /** 返回匹配的事件应推送到哪些策略 */
  dispatch(event: StrategyEvent): string[]
}

export function createEventBus(): EventBus {
  const subs = new Map<string, { subscriptions: EventSubscription[]; symbols: string[] }>()

  return {
    subscribe(id, subscriptions, symbols) {
      subs.set(id, { subscriptions, symbols })
    },
    unsubscribe(id) {
      subs.delete(id)
    },
    dispatch(event) {
      const targets: string[] = []
      for (const [id, { subscriptions, symbols }] of subs) {
        const sub = subscriptions.find(s => s.type === event.type)
        if (!sub) continue

        if (event.type === 'candle') {
          const ce = event as any
          if (!symbols.includes(ce.symbol)) continue
          if (sub.interval && sub.interval !== ce.interval) continue
        }

        targets.push(id)
      }
      return targets
    },
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- core/context.test.ts --reporter=verbose
```

Expected: PASS (~5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/core/context.ts \
        src/strategy-signal/strategy-runner/core/event-bus.ts \
        src/strategy-signal/strategy-runner/core/context.test.ts
git commit -m "feat(strategy-runner): add StrategyContext, RuleContext, and EventBus"
```

---

### Task 11: Data Provider + Output Emitter

**Files:**
- Create: `src/strategy-signal/strategy-runner/data/data-provider.ts`
- Create: `src/strategy-signal/strategy-runner/output/emitter.ts`
- Create: `src/strategy-signal/strategy-runner/data/data-provider.test.ts`

- [ ] **Step 1: 编写 Data Provider 测试**

```typescript
// data/data-provider.test.ts
import { describe, it, expect, vi } from 'vitest'
import type { Candle, CandleEvent } from '../core/types'
import { createEventBus } from '../core/event-bus'
import type { EventBus } from '../core/event-bus'

// 模拟 PgDataStore
function createMockStore(candles: Candle[]) {
  return {
    query: vi.fn().mockResolvedValue(
      candles.map(c => ({ payload: c }))
    ),
  }
}

describe('Candle Polling (组件验证)', () => {
  it('event-bus 按 symbol 过滤 candle 事件', () => {
    const bus = createEventBus()
    bus.subscribe('s1', [{ type: 'candle' }], ['BTC/USDT'])
    bus.subscribe('s2', [{ type: 'candle' }], ['ETH/USDT'])

    const result = bus.dispatch({
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '1h',
      candle: {} as Candle,
      history: [],
    })

    expect(result).toContain('s1')
    expect(result).not.toContain('s2')
  })

  it('event-bus 按 interval 过滤', () => {
    const bus = createEventBus()
    bus.subscribe('s1', [{ type: 'candle', interval: '1h' }], ['BTC/USDT'])

    const result = bus.dispatch({
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '5m',
      candle: {} as Candle,
      history: [],
    })

    expect(result).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- data/data-provider.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 Data Provider + Output Emitter**

```typescript
// data/data-provider.ts
import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Candle, Interval } from '@hon/edgeloop-types'
import type { CandleEvent } from '../core/types'
import type { EventBus } from '../core/event-bus'

export interface DataProvider {
  /** 启动对指定标的的 K 线轮询 */
  startPolling(symbols: string[], interval: string, bus: EventBus): void
  /** 停止轮询 */
  stopPolling(): void
  /** 按时间范围拉取历史数据（供 one-shot 使用） */
  fetchHistory(symbol: string, interval: string, from: number, to: number): Promise<Candle[]>
}

export function createDataProvider(store: PgDataStore, historyDepth: number = 50): DataProvider {
  let timer: ReturnType<typeof setInterval> | null = null

  return {
    startPolling(symbols, interval, bus) {
      timer = setInterval(async () => {
        for (const symbol of symbols) {
          try {
            const events = await store.query({
              symbol,
              interval: interval as Interval,
              from: Date.now() - 3600000, // 最近 1 小时
              to: Date.now(),
            })
            const candles = events.map(e => e.payload as Candle)
            if (candles.length === 0) continue

            const latest = candles[candles.length - 1]
            const history = candles.slice(-historyDepth - 1, -1)

            const event: CandleEvent = {
              type: 'candle',
              symbol,
              interval,
              candle: latest,
              history,
            }

            const targets = bus.dispatch(event)
            // targets 即为需要推送给的策略（由 Runner Service 消费）
          } catch (err) {
            // 单标的查询失败不中断其他标的
            console.error(`[data-provider] Failed to poll ${symbol}:`, err)
          }
        }
      }, 5000) // 5 秒轮询间隔（Phase 2.1 无 ws，用轮询）
    },

    stopPolling() {
      if (timer) { clearInterval(timer); timer = null }
    },

    async fetchHistory(symbol, interval, from, to) {
      const events = await store.query({
        symbol, interval: interval as Interval, from, to,
      })
      return events.map(e => e.payload as Candle)
    },
  }
}
```

```typescript
// output/emitter.ts
import type { StrategyOutput } from '../core/types'

export type OutputCallback = (output: StrategyOutput) => void

export interface OutputEmitter {
  onOutput(cb: OutputCallback): void
  emit(output: StrategyOutput): void
}

export function createOutputEmitter(): OutputEmitter {
  const callbacks: OutputCallback[] = []

  return {
    onOutput(cb) { callbacks.push(cb) },
    emit(output) { callbacks.forEach(cb => cb(output)) },
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- data/data-provider.test.ts --reporter=verbose
```

Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/data/data-provider.ts \
        src/strategy-signal/strategy-runner/output/emitter.ts \
        src/strategy-signal/strategy-runner/data/data-provider.test.ts
git commit -m "feat(strategy-runner): add data provider (polling) and output emitter"
```

---

### Task 12: Runner Service（Continuous 模式）

**Files:**
- Create: `src/strategy-signal/strategy-runner/server/runner-service.ts`
- Create: `src/strategy-signal/strategy-runner/server/runner-service.test.ts`

- [ ] **Step 1: 编写 Runner Service 测试**

```typescript
// server/runner-service.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RunnerService } from './runner-service'
import type { Strategy, CandleEvent, StrategyContext, Instruction } from '../core/types'
import type { Candle } from '@hon/edgeloop-types'
import { createStrategyContext } from '../core/context'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('RunnerService (Continuous)', () => {
  let runner: RunnerService
  let outputs: any[]

  const testStrategy: Strategy = {
    id: 'test-strategy',
    name: 'Test',
    description: 'Test strategy',
    requiredSymbols: 'single',
    subscriptions: [{ type: 'candle', historyDepth: 10 }],
    onEvent(event: CandleEvent, ctx: StrategyContext) {
      if (event.type !== 'candle') return
      const inst: Instruction = {
        type: 'BUY',
        symbol: event.symbol,
        qty: 0.01,
        reason: 'test',
        urgency: 'normal',
        idempotencyKey: `test:BUY:${event.symbol}:candle_${event.candle.timestamp}`,
      }
      return inst
    },
  }

  beforeEach(() => {
    outputs = []
    const emitter = createOutputEmitter()
    emitter.onOutput(o => outputs.push(o))

    runner = new RunnerService({
      lifecycle: createLifecycle(),
      symbolManager: createSymbolManager(),
      eventBus: createEventBus(),
      emitter,
    })
  })

  it('注册策略', () => {
    runner.registerStrategy(testStrategy)
    expect(runner.getStrategy('test-strategy')).toBe(testStrategy)
  })

  it('attach + activate → active', async () => {
    runner.registerStrategy(testStrategy)
    runner.attach('test-strategy', ['BTC/USDT'])
    await runner.activate('test-strategy')
    expect(runner.getStatus('test-strategy')).toBe('active')
  })

  it('标的不足时激活失败', async () => {
    runner.registerStrategy(testStrategy)
    await expect(runner.activate('test-strategy')).rejects.toThrow('symbols')
  })

  it('onEvent 产出的指令进入输出', () => {
    runner.registerStrategy(testStrategy)
    runner.attach('test-strategy', ['BTC/USDT'])
    runner._processEvent('test-strategy', {
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '1h',
      candle: mc(50000),
      history: Array.from({ length: 10 }, () => mc(50000)),
    })
    expect(outputs.length).toBeGreaterThan(0)
    expect(outputs[0].instructions.length).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- server/runner-service.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 RunnerService**

```typescript
// server/runner-service.ts
import type { Strategy, StrategyEvent, StrategyOutput, StrategyStatus, Instruction } from '../core/types'
import type { StrategyLifecycle } from '../core/lifecycle'
import type { SymbolManager } from '../core/symbol-manager'
import type { EventBus } from '../core/event-bus'
import type { OutputEmitter } from '../output/emitter'
import { strategyRegistry, registerStrategy, unregisterStrategy, getStrategy, listStrategies } from '../core/registry'
import { createStrategyContext } from '../core/context'

export class RunnerService {
  private lifecycle: StrategyLifecycle
  private symbolManager: SymbolManager
  private eventBus: EventBus
  private emitter: OutputEmitter
  private sequences = new Map<string, number>()

  constructor(opts: {
    lifecycle: StrategyLifecycle
    symbolManager: SymbolManager
    eventBus: EventBus
    emitter: OutputEmitter
  }) {
    this.lifecycle = opts.lifecycle
    this.symbolManager = opts.symbolManager
    this.eventBus = opts.eventBus
    this.emitter = opts.emitter
  }

  registerStrategy(strategy: Strategy): void {
    registerStrategy(strategy)
    this.lifecycle.register(strategy.id)
    this.sequences.set(strategy.id, 0)
  }

  unregisterStrategy(id: string): void {
    unregisterStrategy(id)
    this.eventBus.unsubscribe(id)
    this.sequences.delete(id)
  }

  getStrategy(id: string): Strategy | undefined {
    return getStrategy(id)
  }

  listStrategies(): Strategy[] {
    return listStrategies()
  }

  // ── 标的管理 ──
  attach(strategyId: string, symbols: string[]): void {
    this.symbolManager.attach(strategyId, symbols)
  }

  updateSymbols(strategyId: string, symbols: string[]): void {
    this.symbolManager.updateSymbols(strategyId, symbols)
  }

  getSymbols(strategyId: string): string[] {
    return this.symbolManager.getSymbols(strategyId)
  }

  // ── 生命周期 ──
  async activate(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    if (!strategy) throw new Error(`Strategy "${strategyId}" not found`)

    const symbols = this.symbolManager.getSymbols(strategyId)
    await this.lifecycle.activate({
      strategyId,
      requiredSymbols: strategy.requiredSymbols,
      symbolCount: symbols.length,
    })

    // 订阅事件
    this.eventBus.subscribe(strategyId, strategy.subscriptions, symbols)

    // 触发钩子
    await strategy.onActivate?.()
  }

  async pause(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.pause(strategyId)
    await strategy?.onPause?.()
  }

  async resume(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.resume(strategyId)
    await strategy?.onResume?.()
  }

  async stop(strategyId: string): Promise<void> {
    const strategy = getStrategy(strategyId)
    await this.lifecycle.stop(strategyId)
    this.eventBus.unsubscribe(strategyId)
    await strategy?.onStop?.()
  }

  getStatus(strategyId: string): StrategyStatus {
    return this.lifecycle.getStatus(strategyId)
  }

  // ── 事件处理 ──
  _processEvent(strategyId: string, event: StrategyEvent): void {
    const strategy = getStrategy(strategyId)
    if (!strategy) return

    const status = this.lifecycle.getStatus(strategyId)
    if (status !== 'active') return

    const seq = (this.sequences.get(strategyId) ?? 0) + 1
    this.sequences.set(strategyId, seq)

    const start = Date.now()

    try {
      const ctx = createStrategyContext({
        strategyId,
        symbol: (event as any).symbol ?? '',
      })

      const result = strategy.onEvent(event, ctx)
      const instructions: Instruction[] = result
        ? Array.isArray(result) ? result : [result]
        : []

      const output: StrategyOutput = {
        signals: [],
        instructions,
        diagnostics: [],
        metadata: {
          strategyId,
          triggerEvent: event.type,
          symbol: (event as any).symbol ?? '',
          evaluationDurationMs: Date.now() - start,
          timestamp: Date.now(),
          traceId: `${strategyId}-${seq}-${Date.now()}`,
          sequence: seq,
        },
      }

      this.emitter.emit(output)
    } catch (err) {
      this.lifecycle.recordError(strategyId)
      // 发射错误诊断
      this.emitter.emit({
        signals: [],
        instructions: [],
        diagnostics: [{
          level: 'error',
          code: 'ON_EVENT_ERROR',
          message: (err as Error).message,
          timestamp: Date.now(),
        }],
        metadata: {
          strategyId,
          triggerEvent: event.type,
          symbol: (event as any).symbol ?? '',
          evaluationDurationMs: Date.now() - start,
          timestamp: Date.now(),
          traceId: `${strategyId}-err-${Date.now()}`,
          sequence: seq,
        },
      })
    }
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- server/runner-service.test.ts --reporter=verbose
```

Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/server/runner-service.ts \
        src/strategy-signal/strategy-runner/server/runner-service.test.ts
git commit -m "feat(strategy-runner): add RunnerService with continuous mode"
```

---

### Task 13: One-shot 模式

**Files:**
- Create: `src/strategy-signal/strategy-runner/server/one-shot-service.ts`
- Create: `src/strategy-signal/strategy-runner/server/one-shot-service.test.ts`

- [ ] **Step 1: 编写 One-shot 测试**

```typescript
// server/one-shot-service.test.ts
import { describe, it, expect, vi } from 'vitest'
import { runOneShot } from './one-shot-service'
import type { OneShotRequest, OneShotResult } from '../core/types'
import type { Candle, Interval } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('One-shot Service', () => {
  it('扫描并返回匹配的标的', async () => {
    const mockStore: any = {
      query: vi.fn().mockImplementation((opts: any) => {
        // RSI oversold → 需要连续下跌（价格递减）
        if (opts.symbol === 'BTC/USDT') {
          return Promise.resolve(
            Array.from({ length: 16 }, (_, i) => ({
              payload: mc(50000 - i * 200),
            }))
          )
        }
        if (opts.symbol === 'ETH/USDT') {
          // 价格平稳 → RSI 不低
          return Promise.resolve(
            Array.from({ length: 16 }, (_, i) => ({
              payload: mc(3000 + Math.random() * 5),
            }))
          )
        }
        return Promise.resolve([])
      }),
    }

    const request: OneShotRequest = {
      ruleIds: ['rsi-oversold'],
      symbols: ['BTC/USDT', 'ETH/USDT'],
      interval: '1h',
      from: Date.now() - 86400000,
      to: Date.now(),
      params: {},
    }

    // 注册 indicator + rule（模拟启动时已注册）
    const { indicatorRegistry } = await import('../indicators/registry')
    const { rsiIndicator } = await import('../indicators/ta/rsi')
    const { registerRule } = await import('../rules/registry')
    const { rsiOversoldRule } = await import('../rules/builtin/rsi-oversold')
    indicatorRegistry.clear()
    const { registerIndicator } = await import('../indicators/registry')
    registerIndicator(rsiIndicator)
    registerRule(rsiOversoldRule)

    const result = await runOneShot(mockStore, request)
    expect(result.matched.length).toBeGreaterThan(0)
    const btcResult = result.matched.find(m => m.symbol === 'BTC/USDT')
    expect(btcResult).toBeDefined()
  })
})
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- server/one-shot-service.test.ts --reporter=verbose
```

- [ ] **Step 3: 实现 One-shot**

```typescript
// server/one-shot-service.ts
import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Interval } from '@hon/edgeloop-types'
import type { OneShotRequest, OneShotResult, OneShotMatchedSymbol } from '../core/types'
import { getRule } from '../rules/registry'
import { createRuleContext } from '../core/context'

/**
 * 一次性扫描实现。
 *
 * 从 PgDataStore 拉取指定时间范围的 K 线，逐标的执行规则，
 * 返回全部规则通过的标的列表（AND 逻辑）。
 *
 * @throws RangeError 当 (to - from) 超过最大查询窗口（7 天）
 */
export async function runOneShot(store: PgDataStore, request: OneShotRequest): Promise<OneShotResult> {
  const WINDOW_MS = 7 * 24 * 60 * 60 * 1000 // 7 天
  if (request.to - request.from > WINDOW_MS) {
    throw new RangeError(`查询窗口不能超过 7 天，当前为 ${request.to - request.from}ms`)
  }

  const start = Date.now()
  const matched: OneShotMatchedSymbol[] = []

  for (const symbol of request.symbols) {
    const events = await store.query({
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })
    const candles = events.map(e => e.payload as any)

    if (candles.length === 0) continue

    const rctx = createRuleContext()
    const signals: any[] = []
    let allPassed = true

    for (const ruleId of request.ruleIds) {
      const rule = getRule(ruleId)
      const params = request.params?.[ruleId] ?? {}
      const judgement = rule.evaluate(candles, params, rctx)

      if (!judgement) {
        allPassed = false
        break
      }

      signals.push({
        ruleId: judgement.ruleId,
        ruleName: rule.name,
        verdict: judgement.verdict,
        confidence: judgement.confidence,
        evidence: judgement.evidence,
        params: judgement.params,
        evaluatedAt: judgement.timestamp,
      })
    }

    if (allPassed) {
      matched.push({ symbol, signals })
    }
  }

  return { matched, durationMs: Date.now() - start }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- server/one-shot-service.test.ts --reporter=verbose
```

- [ ] **Step 5: Commit**

```bash
git add src/strategy-signal/strategy-runner/server/one-shot-service.ts \
        src/strategy-signal/strategy-runner/server/one-shot-service.test.ts
git commit -m "feat(strategy-runner): add one-shot mode implementation"
```

---

### Task 14: Fastify 服务入口 + 路由

**Files:**
- Create: `src/strategy-signal/strategy-runner/server/index.ts`
- Create: `src/strategy-signal/strategy-runner/server/runner-routes.ts`
- Create: `src/strategy-signal/strategy-runner/server/one-shot-routes.ts`

- [ ] **Step 1: 创建 Fastify 入口**

```typescript
// server/index.ts
import { config } from 'dotenv'
config({ path: '../../../../.env' })
import Fastify from 'fastify'
import { PgDataStore } from '@hon/edgeloop/market-data'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { RunnerService } from './runner-service'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { registerRunnerRoutes } from './runner-routes'
import { registerOneShotRoutes } from './one-shot-routes'

const PORT = Number(process.env.STRATEGY_RUNNER_PORT) || 3001
const HOST = process.env.HOST || '0.0.0.0'

export async function main() {
  initialize({ serviceName: 'strategy-runner', systemMetrics: false })

  // 注册内置指标和规则
  registerBuiltinIndicators()
  registerBuiltinRules()

  const lifecycle = createLifecycle()
  const symbolManager = createSymbolManager()
  const eventBus = createEventBus()
  const emitter = createOutputEmitter()

  const runner = new RunnerService({ lifecycle, symbolManager, eventBus, emitter })

  const app = Fastify({ logger: true })
  setupTelemetry(app)

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  let store: PgDataStore | undefined
  try {
    store = new PgDataStore(pgUrl)
  } catch (e) {
    app.log.warn('PgDataStore 连接失败')
  }

  await registerRunnerRoutes(app, runner, store)
  await registerOneShotRoutes(app, store!)

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Strategy Runner listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
```

```typescript
// server/runner-routes.ts
import type { FastifyInstance } from 'fastify'
import type { RunnerService } from './runner-service'
import type { PgDataStore } from '@hon/edgeloop/market-data'

export async function registerRunnerRoutes(app: FastifyInstance, runner: RunnerService, store?: PgDataStore) {
  // 注册策略
  app.post('/api/strategies', async (req, reply) => {
    const body = req.body as any
    runner.registerStrategy(body)
    return { status: 'registered', id: body.id }
  })

  // 绑定标的
  app.post('/api/strategies/:id/attach', async (req, reply) => {
    const { id } = req.params as any
    const { symbols } = req.body as any
    runner.attach(id, symbols)
    return { status: 'attached', symbols: runner.getSymbols(id) }
  })

  // 激活策略
  app.post('/api/strategies/:id/activate', async (req, reply) => {
    const { id } = req.params as any
    await runner.activate(id)
    return { status: runner.getStatus(id) }
  })

  // 暂停/恢复/停止
  app.post('/api/strategies/:id/pause', async (req, reply) => {
    await runner.pause((req.params as any).id)
    return { status: runner.getStatus((req.params as any).id) }
  })

  app.post('/api/strategies/:id/resume', async (req, reply) => {
    await runner.resume((req.params as any).id)
    return { status: runner.getStatus((req.params as any).id) }
  })

  app.post('/api/strategies/:id/stop', async (req, reply) => {
    await runner.stop((req.params as any).id)
    return { status: runner.getStatus((req.params as any).id) }
  })

  // 状态查询
  app.get('/api/strategies/:id', async (req) => {
    return { status: runner.getStatus((req.params as any).id) }
  })

  // 列出所有策略
  app.get('/api/strategies', async () => {
    return runner.listStrategies().map(s => ({
      id: s.id,
      name: s.name,
      status: runner.getStatus(s.id),
    }))
  })
}
```

```typescript
// server/one-shot-routes.ts
import type { FastifyInstance } from 'fastify'
import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { OneShotRequest } from '../core/types'
import { runOneShot } from './one-shot-service'

export async function registerOneShotRoutes(app: FastifyInstance, store: PgDataStore) {
  app.post('/api/one-shot', async (req) => {
    const body = req.body as OneShotRequest
    return runOneShot(store, body)
  })
}
```

- [ ] **Step 2: 验证 TypeScript 编译**

```bash
pnpm --filter @hon/edgeloop/strategy-runner typecheck
```

Expected: 无类型错误

- [ ] **Step 3: Commit**

```bash
git add src/strategy-signal/strategy-runner/server/index.ts \
        src/strategy-signal/strategy-runner/server/runner-routes.ts \
        src/strategy-signal/strategy-runner/server/one-shot-routes.ts
git commit -m "feat(strategy-runner): add Fastify server with continuous and one-shot routes"
```

---

### Task 15: 示例策略 + 示例用户规则 + 整体验证

**Files:**
- Create: `src/strategy-signal/strategy-runner/server/integration.test.ts`
- Verify: `pnpm --filter @hon/edgeloop/strategy-runner test` 全量通过

- [ ] **Step 1: 编写端到端集成测试**

```typescript
// server/integration.test.ts
import { describe, it, expect, vi } from 'vitest'
import { RunnerService } from './runner-service'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import type { Strategy, StrategyContext, CandleEvent, Instruction } from '../core/types'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close + 1, low: close - 1, close, volume: 1000, timestamp: Date.now(), interval: '1h' as any } as Candle
}

describe('Integration: Mean Revert Strategy', () => {
  it('完整生命周期：注册→绑定标的→激活→事件推送→输出指令', async () => {
    // 注册内置指标/规则
    registerBuiltinIndicators()
    registerBuiltinRules()

    const lifecycle = createLifecycle()
    const symbolManager = createSymbolManager()
    const eventBus = createEventBus()
    const emitter = createOutputEmitter()

    const outputs: any[] = []
    emitter.onOutput(o => outputs.push(o))

    const runner = new RunnerService({ lifecycle, symbolManager, eventBus, emitter })

    // 定义一个均值回归策略
    const meanRevertStrategy: Strategy = {
      id: 'mean-revert-rsi',
      name: 'RSI 均值回归',
      description: 'RSI < 30 买入，RSI > 70 卖出',
      requiredSymbols: 'single',
      subscriptions: [{ type: 'candle', historyDepth: 30 }],

      onEvent(event: CandleEvent, ctx: StrategyContext) {
        if (event.type !== 'candle') return
        const allCandles = [...event.history, event.candle]
        const judgement = ctx.evaluateRule('rsi-oversold', allCandles, { period: 14, threshold: 30 })

        if (judgement) {
          const inst: Instruction = {
            type: 'BUY',
            symbol: event.symbol,
            qty: 0.01,
            reason: judgement.evidence,
            urgency: 'normal',
            idempotencyKey: `mean-revert:BUY:${event.symbol}:candle_${event.candle.timestamp}`,
          }
          return inst
        }
        return undefined
      },
    }

    runner.registerStrategy(meanRevertStrategy)
    runner.attach('mean-revert-rsi', ['OKX:BTC-USDT-SWAP'])

    await expect(runner.activate('mean-revert-rsi')).resolves.not.toThrow()
    expect(runner.getStatus('mean-revert-rsi')).toBe('active')

    // 模拟连续下跌 K 线 → RSI 应触发超卖
    const candles = Array.from({ length: 16 }, (_, i) => mc(50000 - i * 200))
    const event: CandleEvent = {
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: '1h',
      candle: candles[15],
      history: candles.slice(0, 14),
    }

    runner._processEvent('mean-revert-rsi', event)

    expect(outputs.length).toBeGreaterThan(0)
    const lastOutput = outputs[outputs.length - 1]
    expect(lastOutput.instructions.length).toBeGreaterThan(0)
    expect(lastOutput.instructions[0].type).toBe('BUY')
    expect(lastOutput.metadata.strategyId).toBe('mean-revert-rsi')
  })
})
```

- [ ] **Step 2: 运行集成测试**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- server/integration.test.ts --reporter=verbose
```

Expected: PASS

- [ ] **Step 3: 运行全量测试**

```bash
pnpm --filter @hon/edgeloop/strategy-runner test -- --reporter=verbose
```

Expected: ALL PASS

- [ ] **Step 4: Commit**

```bash
git add src/strategy-signal/strategy-runner/server/integration.test.ts
git commit -m "test(strategy-runner): add end-to-end integration test (register → activate → event → output)"
```

---

## 验证清单

- [ ] `pnpm --filter @hon/edgeloop/strategy-runner typecheck` — 零类型错误
- [ ] `pnpm --filter @hon/edgeloop/strategy-runner test` — 全部测试通过
- [ ] `/health` 端点返回 `{ status: 'ok' }`
- [ ] `POST /api/strategies` 注册策略成功
- [ ] `POST /api/strategies/:id/attach` 绑定标的成功
- [ ] `POST /api/strategies/:id/activate` 激活成功（标的足够）
- [ ] 标的不足时激活返回错误
- [ ] `POST /api/one-shot` 扫描返回匹配标的
- [ ] `git log --oneline` — 15 个 commit，每个对应一个 Task
