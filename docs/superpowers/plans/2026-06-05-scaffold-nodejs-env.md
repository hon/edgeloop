# scaffold-nodejs-env 实现计划

> **给 AI 执行者:** 步骤使用 checkbox（`- [ ]`）语法追踪进度。

**目标:** 搭建 pnpm workspace monorepo 工程环境，实现 core-types 和 market-data 包。

**架构:** 单一根配置（tsconfig、biome、gitignore），两个 workspace 包位于 `packages/` 下。core-types 发布纯 `.d.ts` 类型。market-data 提供插件接口 + Registry 和 RxJS 流。

**技术栈:** Node.js、pnpm workspaces、TypeScript、tsup、vitest、Biome、RxJS

---

### 任务 1: 根 workspace 配置 & package.json

**文件:**
- 创建: `pnpm-workspace.yaml`
- 创建: `package.json`

- [ ] **步骤 1: 创建 pnpm-workspace.yaml**

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **步骤 2: 创建根 package.json**

```json
{
  "name": "trading-agents",
  "private": true,
  "packageManager": "pnpm@10.8.1",
  "scripts": {
    "build": "tsup --config tsup.config.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "biome check --write .",
    "format": "biome format --write .",
    "typecheck": "tsc --noEmit"
  }
}
```

### 任务 2: 根 TypeScript 配置 & 开发依赖

**文件:**
- 创建: `tsconfig.json`
- 创建: `tsconfig.build.json`
- 修改: `package.json`

- [ ] **步骤 1: 创建根 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "dist",
    "baseUrl": ".",
    "paths": {
      "@hon/trading-agents-types": ["packages/core-types/src"],
      "@hon/trading-agents/market-data": ["packages/market-data/src"]
    }
  },
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **步骤 2: 创建 tsconfig.build.json**

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "declaration": true,
    "declarationMap": true,
    "emitDeclarationOnly": true
  },
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

- [ ] **步骤 3: 安装根开发依赖**

执行: `pnpm add -D -w typescript tsup vitest @biomejs/biome`

### 任务 3: Biome & .gitignore 配置

**文件:**
- 创建: `biome.json`
- 修改: `.gitignore`

- [ ] **步骤 1: 创建 biome.json**

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.4/schema.json",
  "organizeImports": {
    "enabled": true
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true
    }
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "single",
      "semicolons": "asNeeded"
    }
  }
}
```

- [ ] **步骤 2: 更新 .gitignore**

```
node_modules/
dist/
*.tsbuildinfo
coverage/
.turbo/
.env
.env.*
!.env.example
```

### 任务 4: 创建 core-types 包脚手架

**文件:**
- 创建: `packages/core-types/package.json`
- 创建: `packages/core-types/tsconfig.json`
- 创建: `packages/core-types/tsup.config.ts`
- 创建: `packages/core-types/src/`
- 创建: `packages/core-types/src/index.ts`（初始为空）

- [ ] **步骤 1: 创建 core-types package.json**

```json
{
  "name": "@hon/trading-agents-types",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "tsup": "^8.4.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

- [ ] **步骤 2: 创建 core-types tsconfig.json**

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

- [ ] **步骤 3: 创建 core-types tsup.config.ts**

```typescript
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

- [ ] **步骤 4: 创建 core-types src/ 目录**

执行: `mkdir -p packages/core-types/src`

### 任务 5: 实现 core-types — Interval & SymbolDescriptor

**文件:**
- 创建: `packages/core-types/src/interval.ts`
- 创建: `packages/core-types/src/symbol.ts`

- [ ] **步骤 1: 创建 interval.ts**

```typescript
export type Interval = string & { __brand: 'Interval' }

export function interval(s: string): Interval {
  if (!/^\d+[mhdw]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
```

- [ ] **步骤 2: 创建 symbol.ts**

```typescript
export interface SymbolDescriptor {
  exchange: string
  base: string
  quote?: string
  suffix?: string
}

export function parseSymbol(s: string): SymbolDescriptor {
  const [exchange, rest] = s.split(':')
  const parts = rest.split('/')
  const result: SymbolDescriptor = { exchange, base: parts[0] }
  if (parts.length > 1) result.quote = parts[1]
  return result
}
```

### 任务 6: 实现 core-types — EventMeta & 载荷类型

**文件:**
- 创建: `packages/core-types/src/meta.ts`
- 创建: `packages/core-types/src/payloads.ts`

- [ ] **步骤 1: 创建 meta.ts**

```typescript
export interface EventMeta {
  source: string
  symbol: string
  timestamp: number
  receivedAt: number
}
```

- [ ] **步骤 2: 创建 payloads.ts**

```typescript
import type { Interval } from './interval'

export interface Candle {
  interval: Interval
  open: number
  high: number
  low: number
  close: number
  volume: number
  trades?: number
}

export interface Trade {
  price: number
  size: number
  side: 'buy' | 'sell' | 'unknown'
  tradeId: string
}

export interface Quote {
  bidPrice: number
  bidSize: number
  askPrice: number
  askSize: number
}

export interface OrderBookEntry {
  price: number
  size: number
  orderCount?: number
}

export interface OrderBook {
  bids: OrderBookEntry[]
  asks: OrderBookEntry[]
  level: 1 | 2 | 3
}
```

### 任务 7: 实现 core-types — MarketDataEvent & HistoricalQuery 联合类型

**文件:**
- 创建: `packages/core-types/src/events.ts`
- 创建: `packages/core-types/src/queries.ts`

- [ ] **步骤 1: 创建 events.ts**

```typescript
import type { EventMeta } from './meta'
import type { Candle, Trade, Quote, OrderBook } from './payloads'

export type MarketDataEvent =
  | { type: 'candle'; meta: EventMeta; payload: Candle }
  | { type: 'trade'; meta: EventMeta; payload: Trade }
  | { type: 'quote'; meta: EventMeta; payload: Quote }
  | { type: 'orderbook'; meta: EventMeta; payload: OrderBook }
```

- [ ] **步骤 2: 创建 queries.ts**

```typescript
import type { Interval } from './interval'

export interface BaseQuery {
  symbol: string
  from: number
  to: number
}

export type HistoricalQuery =
  | BaseQuery & { type: 'candle'; interval: Interval }
  | BaseQuery & { type: 'trade'; side?: 'buy' | 'sell' }
  | BaseQuery & { type: 'quote' }
  | BaseQuery & { type: 'orderbook'; level?: 1 | 2 | 3 }
```

### 任务 8: 创建 index.ts & 验证构建

**文件:**
- 创建: `packages/core-types/src/index.ts`

- [ ] **步骤 1: 创建 index.ts**

```typescript
export type { Interval } from './interval'
export { interval } from './interval'
export type { SymbolDescriptor } from './symbol'
export { parseSymbol } from './symbol'
export type { Candle, Trade, Quote, OrderBookEntry, OrderBook } from './payloads'
export type { EventMeta } from './meta'
export type { MarketDataEvent } from './events'
export type { BaseQuery, HistoricalQuery } from './queries'
```

- [ ] **步骤 2: 安装 core-types 依赖并构建**

执行: `pnpm install && pnpm --filter @hon/trading-agents-types build`

### 任务 9: 编写 Interval 测试

**文件:**
- 创建: `packages/core-types/src/interval.test.ts`

- [ ] **步骤 1: 编写失败的测试**

```typescript
import { describe, it, expect } from 'vitest'
import { interval } from './interval'

describe('interval', () => {
  it('creates valid interval for "1m"', () => {
    expect(interval('1m')).toBe('1m')
  })

  it('creates valid interval for "5h"', () => {
    expect(interval('5h')).toBe('5h')
  })

  it('creates valid interval for "1d"', () => {
    expect(interval('1d')).toBe('1d')
  })

  it('creates valid interval for "1w"', () => {
    expect(interval('1w')).toBe('1w')
  })

  it('throws for invalid format "abc"', () => {
    expect(() => interval('abc')).toThrow('无效的周期格式')
  })

  it('throws for missing unit "1"', () => {
    expect(() => interval('1')).toThrow('无效的周期格式')
  })

  it('throws for unknown unit "1x"', () => {
    expect(() => interval('1x')).toThrow('无效的周期格式')
  })

  it('throws for empty string', () => {
    expect(() => interval('')).toThrow('无效的周期格式')
  })
})
```

- [ ] **步骤 2: 运行测试**

执行: `pnpm --filter @hon/trading-agents-types test`
预期: 所有测试通过

### 任务 10: 创建 market-data 包脚手架

**文件:**
- 创建: `packages/market-data/package.json`
- 创建: `packages/market-data/tsconfig.json`
- 创建: `packages/market-data/tsup.config.ts`
- 创建: `packages/market-data/src/`

- [ ] **步骤 1: 创建 market-data package.json**

```json
{
  "name": "@hon/trading-agents/market-data",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@hon/trading-agents-types": "workspace:*",
    "tsup": "^8.4.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

- [ ] **步骤 2: 创建 market-data tsconfig.json**

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

- [ ] **步骤 3: 创建 market-data tsup.config.ts**

```typescript
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

- [ ] **步骤 4: 创建 market-data src/ 目录**

执行: `mkdir -p packages/market-data/src`

### 任务 11: 实现 DataSourcePlugin 接口

**文件:**
- 创建: `packages/market-data/src/plugin.ts`

- [ ] **步骤 1: 创建 plugin.ts**

```typescript
import type { Observable } from 'rxjs'
import type { MarketDataEvent, HistoricalQuery, SymbolDescriptor } from '@hon/trading-agents-types'

export interface DataSourcePlugin {
  id: string
  availableSymbols(): Promise<SymbolDescriptor[]>
  connect(config: Record<string, unknown>): Promise<void>
  disconnect(): Promise<void>
  subscribe(symbol: string): Observable<MarketDataEvent>
  unsubscribe(symbol: string): void
  fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]>
}
```

### 任务 12: 实现 Registry 类

**文件:**
- 创建: `packages/market-data/src/registry.ts`

- [ ] **步骤 1: 创建 registry.ts**

```typescript
import type { DataSourcePlugin } from './plugin'

export class Registry {
  private plugins = new Map<string, DataSourcePlugin>()

  register(id: string, plugin: DataSourcePlugin): void {
    if (this.plugins.has(id)) {
      throw new Error(`Plugin "${id}" is already registered`)
    }
    this.plugins.set(id, plugin)
  }

  create(id: string, _config: Record<string, unknown>): DataSourcePlugin {
    const factory = this.plugins.get(id)
    if (!factory) {
      throw new Error(`Plugin "${id}" is not registered`)
    }
    return factory
  }

  availablePlugins(): string[] {
    return Array.from(this.plugins.keys())
  }
}

export const registry = new Registry()

export function createSource(id: string, config: Record<string, unknown>): DataSourcePlugin {
  return registry.create(id, config)
}
```

### 任务 13: 创建 market-data index.ts & 验证构建

**文件:**
- 创建: `packages/market-data/src/index.ts`

- [ ] **步骤 1: 创建 index.ts**

```typescript
export type { DataSourcePlugin } from './plugin'
export { Registry, registry, createSource } from './registry'
```

- [ ] **步骤 2: 安装并构建**

执行: `pnpm install && pnpm --filter @hon/trading-agents/market-data build`

### 任务 14: 编写 Registry 测试

**文件:**
- 创建: `packages/market-data/src/registry.test.ts`

- [ ] **步骤 1: 编写测试**

```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { Registry } from './registry'
import type { DataSourcePlugin } from './plugin'
import { Observable } from 'rxjs'
import type { MarketDataEvent, HistoricalQuery, SymbolDescriptor } from '@hon/trading-agents-types'

describe('Registry', () => {
  let registry: Registry
  let mockPlugin: DataSourcePlugin

  beforeEach(() => {
    registry = new Registry()
    mockPlugin = {
      id: 'test',
      availableSymbols: async () => [],
      connect: async () => {},
      disconnect: async () => {},
      subscribe: () => new Observable<MarketDataEvent>(),
      unsubscribe: () => {},
      fetchHistorical: async () => [],
    }
  })

  it('registers a plugin', () => {
    registry.register('test', mockPlugin)
    expect(registry.availablePlugins()).toEqual(['test'])
  })

  it('throws when registering duplicate id', () => {
    registry.register('test', mockPlugin)
    expect(() => registry.register('test', mockPlugin)).toThrow('already registered')
  })

  it('creates a registered plugin', () => {
    registry.register('test', mockPlugin)
    const instance = registry.create('test', {})
    expect(instance).toBe(mockPlugin)
  })

  it('throws when creating unregistered plugin', () => {
    expect(() => registry.create('unknown', {})).toThrow('is not registered')
  })

  it('returns empty list when no plugins registered', () => {
    expect(registry.availablePlugins()).toEqual([])
  })
})
```

- [ ] **步骤 2: 运行测试**

执行: `pnpm --filter @hon/trading-agents/market-data test`
预期: 所有测试通过

### 任务 15: 集成验证

- [ ] **步骤 1: 全量构建**

执行: `pnpm build` — 所有包编译成功

- [ ] **步骤 2: 全量测试**

执行: `pnpm test` — 所有测试通过

- [ ] **步骤 3: 验证 core-types 为纯类型包**

检查: `ls packages/core-types/dist/*.js` — 不应存在（或只有不包含运行时逻辑的 .mjs/.cjs）
预期: 仅 `.d.ts` 文件存在，无可执行 JS
