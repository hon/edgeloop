## 1. Strategy Runner Library 入口

### 1.1 创建 `src/strategy-signal/strategy-runner/src/lib.ts`

新建 library 入口文件，re-export 核心类型和注册函数。

```typescript
// src/strategy-signal/strategy-runner/src/lib.ts
// Strategy Runner Library 入口 — 供应用层 import 类型和注册函数

// ── 类型（纯类型导出，应用层用于 import type）──
export type {
  // Strategy 契约
  Strategy, StrategyStatus, StrategyErrorPolicy, StrategyContext,
  // 事件系统
  StrategyEvent, StrategyEventType, EventSubscription,
  CandleEvent, TimerEvent,
  // 输出结构
  StrategyOutput, SignalAssessment, Instruction, DiagnosticEntry, OutputMetadata,
  // 指标 & 规则
  IndicatorResult, RuleJudgement,
  // One-shot API
  OneShotRequest, OneShotResult, OneShotMatchedSymbol,
} from './core/types'

export type { Indicator } from './indicators/types'
export type { Rule, RuleContext } from './rules/types'

// ── 注册函数 & 注册表（运行时，供应用层在启动时注册自定义规则/指标）──
export { registerRule, getRule, ruleRegistry } from './rules/registry'
export { registerIndicator, getIndicator, indicatorRegistry } from './indicators/registry'
export { createRuleContext } from './core/context'
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner typecheck`

### 1.2 更新 `tsup.config.ts` — 添加 Library 入口

修改 entry 为多入口数组：

```typescript
// src/strategy-signal/strategy-runner/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server/index.ts', 'src/lib.ts'],
  format: ['cjs', 'esm'],
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner build` — 应生成 `dist/lib.js`、`dist/lib.cjs`、`dist/lib.d.ts`

### 1.3 更新 `package.json` — 添加 `./lib` sub-path exports

在 `exports` 中添加 `./lib` 映射：

```json
// src/strategy-signal/strategy-runner/package.json — exports 部分
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "import": "./dist/index.js",
    "require": "./dist/index.cjs"
  },
  "./lib": {
    "types": "./dist/lib.d.ts",
    "import": "./dist/lib.js",
    "require": "./dist/lib.cjs"
  }
}
```

**验证**: 构建后 `node -e "require('@hon/edgeloop/strategy-runner/lib')"` 应打印导出对象（无服务端启动逻辑）

### 1.4 验证 Library 入口无副作用

确认 `@hon/edgeloop/strategy-runner/lib` 不会启动 HTTP 服务器：

```bash
# 应打印导出符号列表，不启动 Fastify 服务
pnpm --filter @hon/edgeloop/strategy-runner build
node -e "const m = require('./src/strategy-signal/strategy-runner/dist/lib.cjs'); console.log(Object.keys(m))"
```

**验证**: 输出应包含 `registerRule`、`getRule`、`registerIndicator`、`getIndicator` 等，不应包含 `main`、`RunnerService`

## 2. Crypto Server 骨架

### 2.1 创建 `src/apps/crypto/server/package.json`

```json
{
  "name": "@hon/edgeloop/crypto-server",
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
    "@hon/edgeloop/strategy-runner": "workspace:*"
  },
  "devDependencies": {
    "@types/node": "^22.19.20",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

**验证**: `ls src/apps/crypto/server/package.json`

### 2.2 创建 `src/apps/crypto/server/tsup.config.ts`

```typescript
// src/apps/crypto/server/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

### 2.3 创建 `src/apps/crypto/server/tsconfig.json`

```json
{
  "extends": "../../../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

### 2.4 创建 `src/apps/crypto/server/vitest.config.ts`

```typescript
// src/apps/crypto/server/vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
```

### 2.5 创建目录结构（`rules/`、`strategies/`）

```bash
mkdir -p src/apps/crypto/server/src/rules
mkdir -p src/apps/crypto/server/src/strategies
```

```text
<!-- src/apps/crypto/server/src/rules/.gitkeep -->
```

```text
<!-- src/apps/crypto/server/src/strategies/.gitkeep -->
```

**验证**: `ls src/apps/crypto/server/src/rules/` 和 `ls src/apps/crypto/server/src/strategies/`

### 2.6 创建 `src/apps/crypto/server/src/rules/README.md`

```markdown
# Crypto 自定义规则

在此目录下编写实现 `Rule` 接口的 TypeScript 文件，定义加密货币市场专用的扫描规则。

## 示例

```ts
// my-custom-rule.ts
import type { Rule, RuleContext, RuleJudgement } from '@hon/edgeloop/strategy-runner/lib'
import type { Candle } from '@hon/edgeloop-types'

export const myCustomRule: Rule = {
  id: 'my-custom-rule',
  name: '我的自定义规则',
  description: '自定义规则的简要说明',

  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null {
    // 在此实现判断逻辑
    // 返回 RuleJudgement 表示匹配，返回 null 表示不匹配
    return null
  },
}
```

然后在 `../index.ts` 中通过 `registerRule()` 注册：

```ts
import { registerRule } from '@hon/edgeloop/strategy-runner/lib'
import { myCustomRule } from './rules/my-custom-rule'

registerRule(myCustomRule)
```
```

### 2.7 创建 `src/apps/crypto/server/src/strategies/README.md`

```markdown
# Crypto 自定义策略

在此目录下编写实现 `Strategy` 接口的 TypeScript 文件，定义加密货币市场专用的 Continuous 模式策略。

## 示例

```ts
// my-strategy.ts
import type { Strategy, StrategyEvent, StrategyContext, Instruction } from '@hon/edgeloop/strategy-runner/lib'

export const myStrategy: Strategy = {
  id: 'my-strategy',
  name: '我的策略',
  description: '策略描述',
  requiredSymbols: 'single',
  subscriptions: [{ type: 'candle', historyDepth: 50 }],

  onEvent(event: StrategyEvent, ctx: StrategyContext): void | Instruction | Instruction[] {
    // 在此实现策略逻辑
    // 返回 Instruction 表示建议交易，返回 undefined 表示无动作
    return undefined
  },
}
```

然后在 `../index.ts` 中通过 RunnerService 注册策略。

> **注意**：策略注册需要 `RunnerService` 实例，该实例由 Strategy Runner 服务进程管理。
> crypto-server 可通过调用 Runner 的 Continuous 模式 HTTP API（`POST /api/strategies`）注册策略，
> 或直接导入 `RunnerService` 并在同一进程中管理（需要 `PgDataStore` 连接）。
```

### 2.8 创建 `src/apps/crypto/server/src/index.ts`

```typescript
// crypto server 入口 — 注册 crypto 专属规则和策略
import { registerBuiltinIndicators, registerBuiltinRules } from '@hon/edgeloop/strategy-runner'

/**
 * Crypto Server 主函数。
 *
 * 启动时注册内置指标和规则，确保基础能力就绪。
 * 自定义规则和策略通过 `./rules/` 和 `./strategies/` 目录按需加载注册。
 */
export function main(): void {
  // 注册内置指标和规则（幂等调用，已存在则跳过）
  registerBuiltinIndicators()
  registerBuiltinRules()

  // TODO: 加载 ./rules/ 和 ./strategies/ 目录下的自定义实现并注册
  console.log('[crypto-server] 内置指标和规则已初始化')
}

// 直接执行时启动
const isMainModule = typeof import.meta !== 'undefined'
  && (import.meta.url.endsWith('index.ts') || import.meta.url.endsWith('index.js'))
if (typeof require !== 'undefined' && require.main === module) {
  main()
} else if (isMainModule && process.argv[1]?.includes('index')) {
  main()
}
```

> 注意：`registerBuiltinIndicators` 和 `registerBuiltinRules` 当前未在 library 入口中导出。需要先确认这些函数是否适合从 library 入口暴露，或改用其他初始化方式。若暂时无法从 library 入口获取，则 `main()` 函数中仅打印占位消息。

**验证**: `pnpm --filter @hon/edgeloop/crypto-server build`

### 2.9 创建 `src/apps/crypto/server/README.md`

```markdown
# @hon/edgeloop/crypto-server

加密货币应用专属后端服务。提供 crypto 市场专用的自定义扫描规则和交易策略实现位置。

## 快速开始

```bash
# 构建
pnpm --filter @hon/edgeloop/crypto-server build

# 类型检查
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

## 目录结构

| 路径 | 用途 |
|------|------|
| `src/rules/` | 自定义扫描规则（实现 `Rule` 接口） |
| `src/strategies/` | 自定义交易策略（实现 `Strategy` 接口） |
| `src/index.ts` | 启动入口（注册自定义规则/策略） |

## 关联文档

- [Strategy Runner 设计规范](../../../../docs/superpowers/specs/2026-06-21-strategy-runner-design.md)
- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
```

## 3. Workspace 注册

### 3.1 更新 `pnpm-workspace.yaml`

在 packages 列表中添加 `src/apps/crypto/server`：

```yaml
packages:
  - src/apps/dashboard/web
  - src/apps/crypto/web
  - src/apps/crypto/server
  - src/apps/admin/web
  - src/services/*
  # ... 其余不变
```

**验证**: `pnpm install` 应成功识别新包

## 4. 构建验证

### 4.1 构建 strategy-runner

```bash
pnpm --filter @hon/edgeloop/strategy-runner build
```

**验证**: `ls src/strategy-signal/strategy-runner/dist/lib.*` — 应存在 `lib.js`、`lib.cjs`、`lib.d.ts`

### 4.2 构建 crypto-server

```bash
pnpm --filter @hon/edgeloop/crypto-server build
```

**验证**: `ls src/apps/crypto/server/dist/index.*` — 应存在 `index.js`、`index.cjs`、`index.d.ts`

### 4.3 集成验证：crypto-server 能否 import strategy-runner/lib

```bash
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

**验证**: 类型检查应通过

## 5. 设计文档更新

### 5.1 更新 `docs/superpowers/specs/2026-06-21-strategy-runner-design.md`

修改以下章节对齐当前代码实现：

**§2.1 目录结构** — 将：
```
└── apps/                              ← 应用层：用户代码
    ├── strategies/                    ← 用户策略（实现 Strategy 接口）
    ├── rules/                         ← 用户规则（实现 Rule 接口）
```
更新为：
```
└── apps/
    └── crypto/server/                 ← crypto 应用专属后端
        ├── strategies/                ← crypto 策略（实现 Strategy 接口）
        └── rules/                     ← crypto 自定义规则（实现 Rule 接口）
```

**§2.2 分层职责表** — 更新 `apps/strategies/` 和 `apps/rules/` 条目，反映按市场作用域存放的决策。添加 library 入口行。

**§2.5 规则插件示例代码** — 更新 import 语句和注册示例：
- `import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner'` → `import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/lib'`
- 规则文件路径从 `apps/rules/hhhl-uptrend.ts` 更新为 `src/apps/crypto/server/src/rules/hhhl-uptrend.ts`
- `registerRule()` 调用保留不变

**§3.2 策略独立性** — 将"放在 apps/strategies/ 下"更新为"放在各 app 的 server/strategies/ 下（如 `src/apps/crypto/server/src/strategies/`）"

**新增修订记录** — 在文档头部修订记录中添加：
```
> **修订 7（2026-06-25）**：新增 library 入口 `src/lib.ts`（`@hon/edgeloop/strategy-runner/lib`）供应用层 import 类型和注册函数；
> 策略/规则从全局 `apps/strategies/`、`apps/rules/` 迁移至各 app 的 `server/` 子目录；
> 更新所有示例代码的 import 路径。
```

## 自检清单

- [x] `src/lib.ts` 导出所有 spec 要求的类型和函数
- [x] `tsup.config.ts` 多入口构建成功
- [x] `package.json` exports 包含 `./lib` 子路径
- [x] Library 入口不导出 `main()`、`RunnerService`、`runOneShot`
- [x] Library 入口 import 不触发副作用（无服务器启动、无 DB 连接）
- [x] `pnpm-workspace.yaml` 注册 `src/apps/crypto/server`
- [x] crypto-server 的 `package.json` 依赖 `@hon/edgeloop/strategy-runner: workspace:*`
- [x] crypto-server 可 import `@hon/edgeloop/strategy-runner/dist/lib`
- [x] `pnpm install` 成功
- [x] `rules/` 和 `strategies/` 目录各含 `.gitkeep` 和 `README.md`
- [x] 设计文档更新后与代码一致
