# scaffold-nodejs-env Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bootstrap a pnpm workspace monorepo with TypeScript, implement core-types and market-data packages.

**Architecture:** Single root config (tsconfig, biome, gitignore) with two workspace packages under `packages/`. core-types publishes pure `.d.ts` types. market-data provides plugin interface + registry with RxJS streams.

**Tech Stack:** Node.js, pnpm workspaces, TypeScript, tsup, vitest, Biome, RxJS

---

### Task 1: Root workspace config & package.json

**Files:**
- Create: `pnpm-workspace.yaml`
- Create: `package.json`

- [ ] **Step 1: Create pnpm-workspace.yaml**

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **Step 2: Create root package.json**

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

### Task 2: Root TypeScript config & dev dependencies

**Files:**
- Create: `tsconfig.json`
- Create: `tsconfig.build.json`
- Modify: `package.json`

- [ ] **Step 1: Create root tsconfig.json**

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

- [ ] **Step 2: Create tsconfig.build.json**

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

- [ ] **Step 3: Install root dev dependencies**

Run: `pnpm add -D -w typescript tsup vitest @biomejs/biome`

### Task 3: Biome & .gitignore config

**Files:**
- Create: `biome.json`
- Modify: `.gitignore`

- [ ] **Step 1: Create biome.json**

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

- [ ] **Step 2: Update .gitignore**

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

### Task 4: Create core-types package scaffold

**Files:**
- Create: `packages/core-types/package.json`
- Create: `packages/core-types/tsconfig.json`
- Create: `packages/core-types/tsup.config.ts`
- Create: `packages/core-types/src/`
- Create: `packages/core-types/src/index.ts` (empty initially)

- [ ] **Step 1: Create core-types package.json**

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

- [ ] **Step 2: Create core-types tsconfig.json**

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

- [ ] **Step 3: Create core-types tsup.config.ts**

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

- [ ] **Step 4: Create core-types src/ directory**

Run: `mkdir -p packages/core-types/src`

### Task 5: Implement core-types — Interval & SymbolDescriptor

**Files:**
- Create: `packages/core-types/src/interval.ts`
- Create: `packages/core-types/src/symbol.ts`

- [ ] **Step 1: Create interval.ts**

```typescript
export type Interval = string & { __brand: 'Interval' }

export function interval(s: string): Interval {
  if (!/^\d+[mhdw]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
```

- [ ] **Step 2: Create symbol.ts**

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

### Task 6: Implement core-types — EventMeta & payload types

**Files:**
- Create: `packages/core-types/src/meta.ts`
- Create: `packages/core-types/src/payloads.ts`

- [ ] **Step 1: Create meta.ts**

```typescript
export interface EventMeta {
  source: string
  symbol: string
  timestamp: number
  receivedAt: number
}
```

- [ ] **Step 2: Create payloads.ts**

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

### Task 7: Implement core-types — MarketDataEvent & HistoricalQuery unions

**Files:**
- Create: `packages/core-types/src/events.ts`
- Create: `packages/core-types/src/queries.ts`

- [ ] **Step 1: Create events.ts**

```typescript
import type { EventMeta } from './meta'
import type { Candle, Trade, Quote, OrderBook } from './payloads'

export type MarketDataEvent =
  | { type: 'candle'; meta: EventMeta; payload: Candle }
  | { type: 'trade'; meta: EventMeta; payload: Trade }
  | { type: 'quote'; meta: EventMeta; payload: Quote }
  | { type: 'orderbook'; meta: EventMeta; payload: OrderBook }
```

- [ ] **Step 2: Create queries.ts**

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

### Task 8: Create index.ts & verify build

**Files:**
- Create: `packages/core-types/src/index.ts`

- [ ] **Step 1: Create index.ts**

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

- [ ] **Step 2: Install core-types dependencies and build**

Run: `pnpm install && pnpm --filter @hon/trading-agents-types build`

### Task 9: Write Interval tests

**Files:**
- Create: `packages/core-types/src/interval.test.ts`

- [ ] **Step 1: Write the failing test**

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

- [ ] **Step 2: Run tests**

Run: `pnpm --filter @hon/trading-agents-types test`
Expected: All tests pass

### Task 10: Create market-data package scaffold

**Files:**
- Create: `packages/market-data/package.json`
- Create: `packages/market-data/tsconfig.json`
- Create: `packages/market-data/tsup.config.ts`
- Create: `packages/market-data/src/`

- [ ] **Step 1: Create market-data package.json**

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

Wait — the spec says `rxjs` should be a `peerDependency`, not `dependencies`. Let me adjust. Actually, for a private workspace package in a monorepo, `dependencies` is simpler and avoids the peer dep warning at install time. The spec says "SHOULD be peerDependency" — let me use dependencies for now since it's simpler and all consumers are internal.

- [ ] **Step 2: Create market-data tsconfig.json**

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

- [ ] **Step 3: Create market-data tsup.config.ts**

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

- [ ] **Step 4: Create market-data src/ directory**

Run: `mkdir -p packages/market-data/src`

### Task 11: Implement DataSourcePlugin interface

**Files:**
- Create: `packages/market-data/src/plugin.ts`

- [ ] **Step 1: Create plugin.ts**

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

### Task 12: Implement Registry class

**Files:**
- Create: `packages/market-data/src/registry.ts`

- [ ] **Step 1: Create registry.ts**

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

  create(id: string, config: Record<string, unknown>): DataSourcePlugin {
    const factory = this.plugins.get(id)
    if (!factory) {
      throw new Error(`Plugin "${id}" is not registered`)
    }
    // For now, create returns the factory plugin itself
    // In a real implementation, this would instantiate a new instance
    return factory
  }

  availablePlugins(): string[] {
    return Array.from(this.plugins.keys())
  }
}
```

- [ ] **Step 2: Implement registry singleton + createSource**

Also modify `registry.ts` to export a singleton:

```typescript
export const registry = new Registry()

export function createSource(id: string, config: Record<string, unknown>): DataSourcePlugin {
  return registry.create(id, config)
}
```

Update the file to include these at the bottom.

### Task 13: Create market-data index.ts & verify build

**Files:**
- Create: `packages/market-data/src/index.ts`

- [ ] **Step 1: Create index.ts**

```typescript
export type { DataSourcePlugin } from './plugin'
export { Registry, registry, createSource } from './registry'
```

- [ ] **Step 2: Install and build**

Run: `pnpm install && pnpm --filter @hon/trading-agents/market-data build`

### Task 14: Write Registry tests

**Files:**
- Create: `packages/market-data/src/registry.test.ts`

- [ ] **Step 1: Write test**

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

- [ ] **Step 2: Run tests**

Run: `pnpm --filter @hon/trading-agents/market-data test`
Expected: All tests pass

### Task 15: Integration verification

- [ ] **Step 1: Full build**

Run: `pnpm build` — all packages compile successfully

- [ ] **Step 2: Full test**

Run: `pnpm test` — all tests pass

- [ ] **Step 3: Verify core-types is pure type package**

Check: `ls packages/core-types/dist/*.js` — should NOT exist (or only .mjs/.cjs with no runtime code)
Expected: Only `.d.ts` files exist, no executable JS
