# Strategy Runner 设计规范

> 状态：已实施 | 最后更新：2026-06-25（修订 7）
> 原名：agent-engine（已废弃）
>
> **修订 7（2026-06-25）**：新增 library 入口 `src/lib.ts`（`@hon/edgeloop/strategy-runner/dist/lib`）供应用层 import 类型和注册函数；策略/规则从全局 `apps/strategies/`、`apps/rules/` 迁移至各 app 的 `server/` 子目录（如 `src/apps/crypto/server/src/rules/`）；更新所有示例代码的 import 路径；tsup 启用 `dts: true` 生成类型声明；package.json 新增 `./dist/*` wildcard export 支持 deep import。
> **修订 6（2026-06-21）**：新增 §1.1「数据边界」——明确 Runner 只提供交易基础设施数据（K 线/持仓/订单/指标），策略自行 import 外部世界数据（情绪/新闻/日历等）。
> **修订 5（2026-06-21）**：清理重复类型定义、修正示例代码、补充 Indicator 注册 API、澄清 Scanner 迁移依赖链。
> **修订 4（2026-06-21）**：拆分 Indicator（纯计算）与 Rule（判断单元）两层；新增 Rule 插件机制（用户贡献规则）。
> **修订 3（2026-06-21）**：明确策略通过 `StrategyContext.evaluateRule()` 调用规则，不直接依赖 rules 包。
> **修订 2（2026-06-21）**：Scanner 重定位至应用层；策略移至 apps/strategies/；增加标的绑定与双模式设计。

---

## 0. 命名变更

| 旧名 | 新名 | 理由 |
|------|------|------|
| `agent-engine` | **Strategy Runner** | 原名暗示 AI Agent，实际定位是策略运行时框架，名实不符 |
| `strategy-signal/agent-engine/` | `strategy-signal/strategy-runner/` | 目录同步重命名 |

**受影响的文件**：`architecture-overview.md`、`AGENTS.md`、`knowledge-layer.md`、`inventory.json`。

---

## 1. 定位

Strategy Runner 是策略与信号层（`strategy-signal`）的**策略运行时框架**。它是一个纯计算层——接收行情数据，驱动已加载策略评估，输出结构化结果，不做执行决策。

```
行情数据 ──→ Strategy Runner ──→ 结构化输出 ──→ 消费者
                  │               (信号+指令+诊断)   (编排层/trading-engine/Dashboard)
           纯计算，不决策                        决策权完全在外
```

### 核心原则

1. **框架定义契约，策略实现逻辑** —— Runner 只定义 `Strategy` 接口，不限制策略内部做什么
2. **纯计算，无副作用** —— Runner 产出建议，消费者决定是否执行
3. **事件驱动** —— 所有数据到达以事件形式推送给策略，策略按需订阅
4. **标的由应用层注入** —— 策略不硬编码标的，由消费者（Scanner / 编排层）绑定

### 1.1 数据边界：Runner 提供什么，策略获取什么

Strategy Runner 是**市场数据总线**，不是**万物数据总线**。

交易策略所需的因素远不止技术指标——情绪、新闻、日历事件、社交热度、链上数据等来源各异、格式各异。如果 Runner 试图为每种因素提供统一接口，将导致 Runner 无限膨胀成为瓶颈。

**边界判断标准：**

> 这个数据，是「运行任何策略都需要的交易基础设施」吗？
>
> 是 → Runner 提供。
> 否 → 策略自主获取。

| 数据 | 运行任何策略都需要？ | 归属 | 获取方式 |
|------|-------------------|------|---------|
| K 线（Candle） | 是，最基础的市场数据 | **Runner** | `CandleEvent` |
| 当前持仓 | 是，有持仓才有风控 | **Runner** | `PositionUpdateEvent` |
| 订单状态 | 是，有订单才有状态同步 | **Runner** | `OrderUpdateEvent` |
| 定时心跳 | 是，定时评估的驱动力 | **Runner** | `TimerEvent` |
| 技术指标（RSI、MACD…） | 是，几乎所有策略都用 | **Runner** | `ctx.compute()` / Indicator 层 |
| 市场情绪（恐惧贪婪指数） | 否，趋势跟踪策略不用 | **策略** | `import` 外部 API |
| 新闻 / NLP 情绪分 | 否，纯技术策略不用 | **策略** | `import` 外部 API |
| 经济日历（FOMC、财报） | 否，日内策略通常忽略 | **策略** | `import` 外部 API |
| 社交媒体热度 | 否，极少数策略才用 | **策略** | `import` 外部 API |
| 策略自身盈亏 / 回撤 | 否，策略特有逻辑 | **策略** | `ctx.getState/setState` 自算 |

**策略是 TypeScript 应用，不是沙箱脚本：**

策略天然可以 `import` npm 包、调 HTTP API、读本地文件。Runner 不限制策略的 import 能力——它的价值是提供**必需且通用**的基础设施，而不是替代策略做所有数据获取。

```
┌─────────────────────────────────────────────┐
│                  Strategy                    │
│                                             │
│  import { FearGreedIndex } from 'alt-data'  │  ← 策略自主获取外部世界数据
│  import { Calendar } from 'econ-cal'         │
│                                             │
│  onEvent(event, ctx) {                      │
│    const rsi = ctx.compute('rsi', candles)  │  ← Runner 提供的市场数据
│    const fearIdx = await fearGreed.now()    │  ← 策略自己拉的
│    const isFOMC = calendar.isToday('FOMC')  │
│                                             │
│    if (rsi < 30 && fearIdx < 25 && !isFOMC) {│ ← 策略自有组合逻辑
│      return buildInstruction(...)            │
│    }                                        │
│  }                                          │
└─────────────────────────────────────────────┘
```

**策略间共享自产数据（Phase 3）：**

若一条策略获取了外部数据且其他策略或 Dashboard 需要消费，可通过 `CustomEvent` 推入 Runner 的事件总线：

```
策略 A 获取情绪数据 → ctx.emit('custom', { name: 'fear-greed', payload: { value: 22 } })
Dashboard / 策略 B → 订阅 'custom' → 收到更新
```

注意：Runner 只负责**传输**，不负责**生产**。获取数据的责任始终在策略侧。

---

## 2. 架构

### 2.1 目录结构

```
src/
├── strategy-signal/                   ← 平台层：框架代码
│   ├── strategy-runner/               📋 策略运行时引擎
│   │   ├── server/                    ← Fastify 服务入口
│   │   │   ├── index.ts
│   │   │   ├── runner-routes.ts       ← continuous 模式 API
│   │   │   └── one-shot-routes.ts     ← one-shot 模式 API
│   │   ├── core/                      ← 框架核心
│   │   │   ├── types.ts               ← Strategy / Rule / Indicator 接口 + 事件/输出类型
│   │   │   ├── registry.ts            ← 策略注册表 + 规则注册表
│   │   │   ├── lifecycle.ts           ← 生命周期状态机
│   │   │   ├── event-bus.ts           ← 内部事件总线
│   │   │   └── symbol-manager.ts      ← 标的绑定管理
│   │   ├── data/                      ← 数据接入
│   │   │   └── data-provider.ts       ← 从 PgDataStore 拉取 K 线
│   │   ├── output/                    ← 输出管道
│   │   │   └── emitter.ts             ← 结果发射器 (回调 / NATS / gRPC)
│   │   ├── lib.ts                      ✅ Library 入口（供应用层 import 类型和注册函数）
│   │   └── README.md
│   │
│   ├── indicators/                    ✅ 内置指标（纯计算，平台维护）
│   │   ├── types.ts                   ← Indicator 接口
│   │   ├── index.ts                   ← indicatorRegistry
│   │   └── ta/                        ← 技术指标（RSI、MACD、布林带 等）
│   │
│   └── rules/                         ✅ 内置规则（判断单元，平台维护）
│       ├── types.ts                   ← Rule 接口
│       ├── index.ts                   ← ruleRegistry + registerRule()
│       └── builtin/                   ← 内置规则（组合 indicator + 条件判断）
│
└── apps/                              ← 应用层：用户代码
    ├── crypto/                         ← 数字货币市场专属
    │   ├── web/                        ← React 前端
    │   └── server/                     ✅ crypto 专属后端
    │       ├── strategies/             ← crypto 策略（实现 Strategy 接口）
    │       └── rules/                  ← crypto 自定义规则（实现 Rule 接口）
    ├── scanner/                        ← 扫描器（使用 Runner one-shot 模式）
    │   └── ...
    ├── dashboard/                     ✅ 仪表盘
    ├── trade-journal/                 🔲 未来：交易记录/复盘
    └── pre-trade-score/              🔲 未来：盘前打分
```

> **修订 7 说明**：原设计中 `apps/strategies/` 和 `apps/rules/` 作为全局目录，现按市场作用域迁移至各 app 的 `server/` 子目录（如 `src/apps/crypto/server/src/rules/`），因为不同市场的规则逻辑差异显著。

### 2.2 分层职责

| 层 | 内容 | 维护者 | 依赖方向 |
|----|------|--------|---------|
| `strategy-signal/strategy-runner/` | 运行时引擎 | 平台 | 依赖 `shared/`、`market-interface/data/`、同层 `indicators/`、`rules/` |
| `strategy-signal/indicators/` | 内置指标（纯计算） | 平台 | 无业务依赖 |
| `strategy-signal/rules/` | 内置规则（判断单元） | 平台 | 依赖同层 `indicators/` |
| `strategy-signal/strategy-runner/src/lib.ts` | Library 入口（纯类型 + 注册函数） | 平台 | 无副作用，供应用层 `import` |
| `apps/crypto/server/rules/` | crypto 自定义规则 | 用户 | 实现 `Rule` 接口（来自 Runner lib） |
| `apps/crypto/server/strategies/` | crypto 自定义策略 | 用户 | 实现 `Strategy` 接口（来自 Runner lib） |
| `apps/scanner/` | 扫描器 | 应用 | 调用 Runner one-shot 模式 |

**关键规则**：
- 各 app 的 `server/rules/` 和 `server/strategies/` 通过 `@hon/edgeloop/strategy-runner/dist/lib` 导入类型和注册函数
- 其他应用（trade-journal、pre-trade-score 等）不直接 import 策略/规则代码，通过 Runner 的统一 API 驱动
- `registerBuiltinIndicators()` 和 `registerBuiltinRules()` 已纳入 library 入口，应用层可安全调用（幂等）

```
所有应用 ──→ strategy-signal/strategy-runner（接口 + API）
                          ↑
          apps/crypto/server/rules/ + apps/crypto/server/strategies/ 在此注册
```

### 2.3 与 Scanner 的关系

Scanner 是 Strategy Runner 的**消费者**，不是对等模块：

```
                   Strategy Runner
              ┌──────────┼──────────┐
              │                     │
        continuous 模式       one-shot 模式
        (实时盯盘)             (一次性扫描)
              │                     │
              ▼                     ▼
        编排层 / 实盘          Scanner 应用
                                         │
                              用户用 Scanner 扫全市场
                              → 找到候选标的
                              → 挑几个 → attach 到 Runner continuous 模式
```

| 维度 | Scanner | Strategy Runner |
|------|---------|-----------------|
| 层级 | `apps/`（应用层） | `strategy-signal/`（平台层） |
| 角色 | Runner 的消费者 | 策略执行引擎 |
| 触发 | 用户 HTTP 请求 | 行情事件 / API 调用 |
| 数据源 | 不直接读 DB | 通过 PgDataStore 拉 K 线 |
| 输出 | 匹配的 symbol 列表 | 信号 + 指令 + 诊断 |

**Scanner 不自己执行规则——它调用 Runner 的 one-shot 模式。**

### 2.4 Indicator 与 Rule 分层

交易信号源自两层抽象：**Indicator（指标）纯计算，Rule（规则）做判断**。

```
Indicator（指标）                  Rule（规则）
─────────────────────            ─────────────────────────
纯计算，无判断                    有判断，输出结论
RSI(14) = [45, 42, 38, 28]       RSI 超卖 = RSI < 30 AND RSI 正在回升
High/Low 序列 = [102, 105, ...]   HH/HL = 最近 N 根 K 线高点逐级抬高
                                         AND 低点逐级抬高
MACD 柱 = [-0.01, -0.03, ...]    MACD 底背离 = 价格新低 AND MACD 未新低
```

**为什么需要两层：**

- 单一指标（RSI=28.5）不能独立构成交易判断——还需要方向、确认条件等
- HH/HL 这类结构判断需要组合多个指标（High 序列、Low 序列、趋势确认），不可能用一个函数表达
- 两层分离后，Indicator 可被多个 Rule 复用（如 `computeRSI` 被 `rsi-oversold` 和 `rsi-divergence` 同时使用）

#### 接口定义概览

| 接口 | 位置 | 职责 |
|------|------|------|
| `Indicator` | 本节 | 纯计算——接收 K 线，返回数值序列 |
| `Rule` | 本节 | 判断单元——组合 indicator + 条件逻辑，输出结论 |
| `RuleContext` | 本节 | Rule 内部调用 indicator 的通道 |
| `IndicatorResult` | §3.1 | Indicator 计算结果（跨 context 共用） |
| `RuleJudgement` | §3.1 | Rule 判断结论（跨 context 共用） |

#### Indicator 接口

```typescript
// strategy-signal/indicators/types.ts
interface Indicator {
  id: string
  name: string
  description: string
  /** 纯计算——返回数值序列，不做判断 */
  compute(candles: Candle[], params: Record<string, unknown>): IndicatorResult
}
```

> `IndicatorResult` 定义见 §3.1 `StrategyContext` 节。

**Phase 2.1 内置指标清单（7 个）：**

| ID | 名称 | 说明 |
|----|------|------|
| `sma` | 简单移动平均 | SMA(close, period) |
| `ema` | 指数移动平均 | EMA(close, period) |
| `rsi` | 相对强弱指标 | RSI(close, period=14) |
| `macd` | MACD | DIF/DEA/柱 (fast=12, slow=26, signal=9) |
| `bollinger` | 布林带 | 中轨/上轨/下轨 (period=20, stddev=2) |
| `atr` | 平均真实波幅 | ATR(period=14) |
| `volume` | 成交量统计 | Volume SMA + 相对变化率 |

#### Rule 接口

```typescript
// strategy-signal/rules/types.ts
interface Rule {
  id: string
  name: string
  description: string
  /**
   * 判断——内部组合 indicator + 条件逻辑，输出结论。
   * Runner 通过 StrategyContext 提供 compute() 方法，Rule 内部用它调 indicator。
   */
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null
}

interface RuleContext {
  /** 调用任意已注册的 indicator */
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
}
```

> `RuleContext.compute` 签名与 `StrategyContext.compute` 相同——Runner 内部复用同一实现。  
> `RuleJudgement` 定义见 §3.1 `StrategyContext` 节。

#### 依赖关系

```
apps/crypto/server/rules/ ──→ 实现 Rule 接口 ──→ registerRule() ──→ strategy-signal/strategy-runner
apps/crypto/server/strategies/ ──→ 实现 Strategy 接口 ──→ registerStrategy() ──→ same

                    strategy-signal/strategy-runner
                         │            │
                   层内 import   层内 import
                         ▼            ▼
              strategy-signal/indicators/   strategy-signal/rules/
              (computeRSI, computeMACD…)    (rsi-oversold, hhhl-uptrend…)
                         ▲
                         │ 层内 import
              strategy-signal/rules/ (内置 rule 调 indicator)
```

- **策略**：通过 `ctx.evaluateRule()` 调 Rule，通过 `ctx.compute()` 调 Indicator。不直接 import indicators 或 rules
- **Rule**：通过 `RuleContext.compute()` 调 Indicator。不直接 import indicators
- **Runner**：是唯一直接依赖 indicators 和 rules 包的模块（层内合法）

**`evaluateRule()` 内部转换：**

```
StrategyContext.evaluateRule('rsi-oversold', candles, params)
  → Runner 内部构造 RuleContext { compute: ctx.compute }
  → 调用 Rule.evaluate(candles, params, ruleContext)
  → 返回 RuleJudgement | null
```

即 `StrategyContext.evaluateRule()` 和 `Rule.evaluate()` 的 `ctx` 参数是不同对象——策略看到的是 `StrategyContext`，Rule 内部看到的是 `RuleContext`，Runner 负责构造后者。

---

### 2.5 规则插件机制

与 Strategy 插件模式一致，Rule 接口由平台定义（`strategy-signal/rules/types.ts`），用户在各 app 的 `server/rules/` 下实现，通过 `registerRule()` 注入。

```typescript
// src/apps/crypto/server/src/rules/hhhl-uptrend.ts
import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'

export const hhhlUptrendRule: Rule = {
  id: 'hhhl-uptrend',
  name: 'HH/HL 上升趋势',
  description: '最近 N 根 K 线形成逐级抬高的高点和低点',

  evaluate(candles, params, ctx) {
    const n = (params.lookback as number) ?? 5

    // 原始价格序列直接从 candles 读取，不必走 indicator
    const highs = candles.map(c => c.high)
    const lows = candles.map(c => c.low)

    // HH: 最近 N 根的最高点逐级抬高
    const isHH = highs.slice(-n).every((h, i, arr) => i === 0 || h > arr[i - 1])
    // HL: 最近 N 根的最低点逐级抬高
    const isHL = lows.slice(-n).every((l, i, arr) => i === 0 || l > arr[i - 1])

    if (isHH && isHL) {
      return {
        ruleId: 'hhhl-uptrend',
        verdict: 'LONG',
        confidence: 0.8,
        evidence: `近${n}根K线形成HH/HL上升结构`,
        params,
        timestamp: Date.now()
      }
    }
    return null
  }
}
```

**插件原则：**

| 项 | 说明 |
|----|------|
| **接口在上，实现在下** | `Rule` 类型定义在 `strategy-signal/`，实现在 `apps/` |
| **注册表防冲突** | `registerRule()` 检测 ID 冲突，重复注册抛错 |
| **Indicator 暂不开放插件** | Indicator 涉计算正确性（错一个影响所有下游），先由平台维护。用户 Rule 通过 `RuleContext.compute()` 消费已有 indicator |
| **原始数据 vs Indicator** | `candles` 上的 OHLCV 字段可直接读取，无需走 indicator。Indicator 用于派生计算（RSI、MACD 等需要多步数学运算的指标） |
| **用户 Rule 与内置 Rule 平等** | Runner 不区分来源，统一入口 `evaluateRule()`

---

## 3. 策略契约

### 3.1 Strategy 接口

```typescript
/**
 * 策略定义——Strategy Runner 管理的最小契约。
 *
 * 策略只需声明身份、订阅、事件处理逻辑和生命周期钩子。
 * Runner 不关心策略内部如何评估信号、如何产指令。
 */
interface Strategy {
  /** 策略唯一 ID */
  id: string

  /** 策略显示名称 */
  name: string

  /** 策略描述 */
  description: string

  /** 标的数量要求。未满足时 Runner 拒绝激活。 */
  requiredSymbols: 'single' | 'multi'

  /** 事件订阅声明（不含 symbols——标的由应用层注入） */
  subscriptions: EventSubscription[]

  /**
   * 统一事件入口。
   *
   * 所有 Runner 推送的事件都经过此方法。
   * 返回 undefined 表示无动作，返回 Instruction 或 Instruction[] 表示策略建议。
   *
   * @param event - Runner 推送的事件
   * @param context - 策略上下文，提供跨调用状态存储和共享数据访问
   * @returns 策略建议的指令，或 undefined（无建议）
   */
  onEvent(event: StrategyEvent, context: StrategyContext): void | Instruction | Instruction[]

  // ── 生命周期钩子（均可选）──

  /** 策略激活时调用（registered → active） */
  onActivate?(): Promise<void>

  /** 策略暂停时调用（active → paused） */
  onPause?(): Promise<void>

  /** 策略恢复时调用（paused → active） */
  onResume?(): Promise<void>

  /** 策略停止时调用（任意 → stopped） */
  onStop?(): Promise<void>
}
```

#### 标的绑定

策略不声明具体标的。标的由应用层通过 Runner API 注入：

```typescript
// Runner API
runner.attach(strategyId: string, symbols: string[]): void
runner.updateSymbols(strategyId: string, symbols: string[]): void
runner.getSymbols(strategyId: string): string[]
```

**行为规则：**

- 策略注册后处于 `registered` 状态
- 激活前必须 attach 至少 `requiredSymbols` 数量的标的，否则拒绝激活并返回错误
- attach 可多次调用追加标的
- `updateSymbols` 全量替换——停旧订阅、开新订阅
- Runner 按 attached symbols 从 PgDataStore 拉取对应 K 线数据
- 策略在 `onEvent` 中通过 `event.symbol` 区分当前处理哪个标的

#### 示例：Scanner → Runner 的标的流转

```
用户用 Scanner 扫全市场 → 找到 RSI<30 的 15 个标的
  → 选 3 个 → Runner.attach('mean-revert', [标的1, 标的2, 标的3])
  → Runner.activate('mean-revert')
  → Runner 订阅这 3 个标的的 K 线数据
  → 策略持续评估这 3 个标的
```

#### StrategyContext

```typescript
/**
 * 策略上下文——Runner 在每次 onEvent 调用时注入。
 *
 * 提供跨调用状态存储和共享数据访问，
 * 策略不直接持有可变状态，而是通过 context 读写。
 */
interface StrategyContext {
  /** 当前评估的标的 */
  symbol: string

  /** 策略 ID（与 Strategy.id 一致） */
  strategyId: string

  /**
   * 读取策略私有状态。
   * 返回上次 setState 存入的值，首次调用返回 undefined。
   */
  getState<T = unknown>(): T | undefined

  /**
   * 写入策略私有状态。
   * 状态在策略生命周期内持久化，stop 后清除。
   */
  setState<T = unknown>(state: T): void

  /**
   * 获取 Runner 共享数据（如历史 K 线缓存），避免策略自行查询 PgDataStore。
   * @param key - 数据键（如 `'candle:AAPL:1h'`）
   */
  getSharedData<T = unknown>(key: string): T | undefined

  /**
   * 调用 Indicator（纯计算），返回原始数值序列。
   *
   * 策略可直接使用原始值做自定义判断，绕过 Rule 层。
   * 例：`ctx.compute('rsi', candles, { period: 14 })` → `{ values: [45,42,38,28], latest: 28 }`
   *
   * @param indicatorId - 指标 ID（如 'rsi', 'macd'）
   * @param candles - K 线序列（时间升序，含当前 candle）。
   *                 典型用法：`[...event.history, event.candle]`
   * @param params - 指标参数
   * @returns 原始计算结果
   */
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult

  /**
   * 调用 Rule（判断单元），返回判断结论。
   *
   * Rule 内部组合 indicator + 条件逻辑，输出带有 verdict/confidence 的结构化结论。
   * 策略不直接依赖 rules 包，所有规则能力通过 context 注入。
   * 例：`ctx.evaluateRule('rsi-oversold', candles, { period: 14 })`
   *
   * @param ruleId - 规则 ID（如 'rsi-oversold', 'hhhl-uptrend'）
   * @param candles - K 线序列（时间升序，含当前 candle）。
   *                 典型用法：`[...event.history, event.candle]`
   * @param params - 规则参数
   * @returns 判断结论（null = 无匹配）
   */
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null
}

/**
 * Indicator 计算结果。
 */
interface IndicatorResult {
  /** 指标 ID */
  indicatorId: string
  /** 原始计算值数组（如 RSI 序列），长度 ≤ candles.length */
  values: number[]
  /** 最新值 */
  latest: number
}

/**
 * Rule 判断结论。
 */
interface RuleJudgement {
  /** 规则 ID */
  ruleId: string
  /** 判断结论 */
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  /** 置信度 0~1 */
  confidence: number
  /** 人类可读的证据描述 */
  evidence: string
  /** 评估时使用的参数快照 */
  params: Record<string, unknown>
  /** 判断时间戳 (Unix ms) */
  timestamp: number
}
```

### 3.2 策略独立性

策略代码不放在 `strategy-runner/` 内部。策略是用户实现的插件，放在各 app 的 `server/strategies/` 下（如 `src/apps/crypto/server/src/strategies/`），实现 `Strategy` 接口后通过 Runner 的注册表接入。类型和注册函数通过 `@hon/edgeloop/strategy-runner/dist/lib` 导入。

```
apps/crypto/server/strategies/ → implements Strategy → registerStrategy() → Runner 管理其生命周期
```

---

## 4. 事件系统

### 4.1 事件类型

```typescript
/** 事件订阅声明 */
interface EventSubscription {
  type: StrategyEventType
  interval?: string           // 可选过滤：只接收指定 K 线周期的事件（如 '5m', '1h'）
  historyDepth?: number       // 仅 candle 事件：附带多少根历史 K 线（默认 50）
}

type StrategyEventType = 'candle' | 'signal' | 'order_update' | 'position_update' | 'timer' | 'custom'

/** Runner 推送的所有事件 */
type StrategyEvent = CandleEvent | SignalEvent | OrderUpdateEvent | PositionUpdateEvent | TimerEvent | CustomEvent

interface CandleEvent {
  type: 'candle'
  symbol: string              // 交易对
  interval: string            // K 线周期
  candle: Candle              // 当前闭合的 K 线（最新一根）
  /**
   * 历史 K 线（不含当前 candle，时间升序）。
   *
   * 深度由策略的 EventSubscription.historyDepth 决定（默认 50 根）。
   * 例：historyDepth=50 时，history 包含 candle 之前的 50 根，
   *     加上 candle 共 51 根可用。
   */
  history: Candle[]
}

/**
 * 信号事件——跨策略信号传递。
 *
 * Phase 3 启用：Scanner / 其他策略产出的信号作为事件推送给订阅策略。
 * Phase 2.1 仅做类型定义占位，Runner 不发射此事件。
 */
interface SignalEvent {
  type: 'signal'
  symbol: string
  ruleId: string              // 触发信号来源（如 'rsi-oversold', 'hhhl-uptrend'）
  evidence: string
  params: Record<string, unknown>
  timestamp: number
}

interface OrderUpdateEvent {
  type: 'order_update'
  orderId: string
  status: OrderStatus
  symbol: string
  filledQty?: number
  avgPrice?: number
  timestamp: number
}

interface PositionUpdateEvent {
  type: 'position_update'
  symbol: string
  qty: number
  avgPrice: number
  pnl?: number
  timestamp: number
}

interface TimerEvent {
  type: 'timer'
  interval: string            // 策略声明的心跳频率
  tick: number                // 递增计数器
}

interface CustomEvent {
  type: 'custom'
  name: string                // 自定义事件名
  payload: unknown
  timestamp: number
}
```

### 4.2 事件过滤规则

- Runner 根据策略的 `subscriptions` 声明，只推送策略订阅的事件类型
- `symbol` 的过滤由 Runner 内部按 `attach()` 绑定的标的自动过滤——`subscriptions` 不再声明 `symbols`
- 若声明了 `interval`，只推送匹配 K 线周期的事件
- `timer` 事件的频率由 Runner 全局配置，策略声明 `interval` 决定是否接收

---

## 5. 生命周期状态机

```
                    ┌─────────────────────────┐
                    │                         │
                    ▼                         │
registered ──→ active ←──── paused           │
  (已加载)     (运行中)  resume() (暂停)       │
                │  │                  │       │
       onEvent  │  │  连续错误<N       │ 手动  │
       抛异常    │  └──→ error ────────┘       │
                │       (异常)                 │
                │         │ 连续错误>=N        │
                ▼         ▼                   ▼
              ──────── stopped ────────────────┘
                     (终止，任意非终态可达)
```

### 5.1 状态定义

| 状态 | 含义 | 事件推送 | 钩子调用 |
|------|------|---------|---------|
| `registered` | 策略已加载，尚未激活 | ❌ 不推送 | — |
| `active` | 正在运行，持续评估 | ✅ 推送 | `onActivate` 调用后 |
| `paused` | 暂定评估，保留状态 | ❌ 不推送 | `onPause` 调用后 |
| `stopped` | 永久终止，释放资源 | ❌ 不推送 | `onStop` 调用后 |
| `error` | 策略内部异常 | ❌ 停止推送 | `onPause` 调用后 |

### 5.2 状态转换规则

| 从 | 到 | 触发条件 |
|----|----|---------|
| `registered` | `active` | 手动激活 / 启动时 autoActivate=true |
| `active` | `paused` | 手动暂停 / 外部信号（如风控事件） |
| `paused` | `active` | 手动恢复 |
| `active` | `error` | Runner 捕获 `onEvent` 内异常 |
| `error` | `active` | 自动恢复（间隔 > minRecoveryInterval + 连续错误 < maxConsecutiveErrors） |
| `error` | `stopped` | 连续错误 >= maxConsecutiveErrors |
| 任意非终态 | `stopped` | 手动停止 / 系统关闭 / 致命错误 |

**激活前置检查**：`registered → active` 转换前，Runner 检查 `getSymbols(strategyId).length >= strategy.requiredSymbols`，不满足则拒绝并返回错误。

### 5.3 异常处理

```typescript
interface StrategyErrorPolicy {
  /** 连续错误超过此次数自动停止策略（默认 3） */
  maxConsecutiveErrors: number
  /** 最短恢复间隔 ms（默认 30000） */
  minRecoveryIntervalMs: number
}
```

框架行为：
1. `onEvent` 抛出异常 → Runner 捕获，策略状态 → `error`
2. 记录错误计数，发射 `DiagnosticEntry`（level='error'）
3. 若连续错误数 < `maxConsecutiveErrors`：等待 `minRecoveryIntervalMs` 后尝试恢复 → `active`
4. 若连续错误数 >= `maxConsecutiveErrors`：自动 → `stopped`，发射告警诊断

---

## 6. Runner API

Strategy Runner 提供两组 API：continuous 模式（用于实盘盯盘）和 one-shot 模式（用于扫描/回测）。

### 6.1 Continuous 模式 API

```typescript
// 策略管理
registerStrategy(strategy: Strategy): void
unregisterStrategy(strategyId: string): void
getStrategy(strategyId: string): Strategy | undefined
listStrategies(): Strategy[]

// 标的管理
attach(strategyId: string, symbols: string[]): void
updateSymbols(strategyId: string, symbols: string[]): void
getSymbols(strategyId: string): string[]

// 生命周期
activate(strategyId: string): Promise<void>
pause(strategyId: string): Promise<void>
resume(strategyId: string): Promise<void>
stop(strategyId: string): Promise<void>
getStatus(strategyId: string): StrategyStatus

// 规则管理
registerRule(rule: Rule): void
unregisterRule(ruleId: string): void
getRule(ruleId: string): Rule | undefined

// Indicator 管理（内部 API，启动时由 indicators/index.ts 调用，不对外开放插件）
registerIndicator(indicator: Indicator): void
getIndicator(id: string): Indicator | undefined

// 输出
onOutput(callback: (output: StrategyOutput) => void): void
```

### 6.2 One-shot 模式 API

供 Scanner / 回测等应用使用。一次性评估，不订阅行情。

```typescript
/**
 * 一次性扫描请求。
 */
interface OneShotRequest {
  /** 使用的规则 ID 列表（如 ['rsi-oversold', 'hhhl-uptrend']） */
  ruleIds: string[]
  /** 扫描的标的列表 */
  symbols: string[]
  /** K 线周期 */
  interval: string
  /** 时间范围起 (Unix ms) */
  from: number
  /** 时间范围止 (Unix ms) */
  to: number
  /** 规则参数 */
  params?: Record<string, Record<string, unknown>>
}

/**
 * 一次性扫描结果。
 */
interface OneShotResult {
  /** 匹配的标的详情 */
  matched: OneShotMatchedSymbol[]
  /** 扫描耗时 (ms) */
  durationMs: number
}

interface OneShotMatchedSymbol {
  symbol: string
  /** 每条规则的评估详情 */
  signals: SignalAssessment[]
}

/**
 * 一次性扫描——不注册策略，不绑生命周期。
 * Runner 从 PgDataStore 拉取指定时间范围的 K 线，逐标的执行规则。
 *
 * @throws RangeError 当 (to - from) 超过最大查询窗口（默认 7 天）时
 */
runner.oneShot(request: OneShotRequest): Promise<OneShotResult>
```

---

## 7. Runner 输出（Continuous 模式）

### 7.1 输出结构

```typescript
/**
 * Strategy Runner 的完整输出。
 * 消费者按需使用各部分——编排层消费指令，Dashboard 消费诊断。
 */
interface StrategyOutput {
  /** 信号评估详情 */
  signals: SignalAssessment[]

  /** 策略建议的交易指令 */
  instructions: Instruction[]

  /** 运行诊断信息 */
  diagnostics: DiagnosticEntry[]

  /** 元信息 */
  metadata: OutputMetadata
}
```

### 7.2 信号评估（SignalAssessment）

```typescript
/**
 * 策略对单条规则的评估结果。
 *
 * 一条策略可能内部用多个规则组合，每条规则的评估独立记录。
 */
interface SignalAssessment {
  /** 规则 ID（如 'rsi-oversold', 'hhhl-uptrend'） */
  ruleId: string
  /** 规则名称（人类可读） */
  ruleName: string
  /** 评估结论 */
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  /**
   * 置信度 0~1。
   * - 0.9+：强信号
   * - 0.5-0.9：弱信号
   * - <0.5：噪声
   */
  confidence: number
  /** 人类可读的证据描述（如「RSI=28.5，低于阈值 30」） */
  evidence: string
  /** 评估时使用的参数快照 */
  params: Record<string, unknown>
  /** 评估时间戳 (Unix ms) */
  evaluatedAt: number
}
```

### 7.3 交易指令（Instruction）

```typescript
/**
 * 策略建议的交易指令。
 *
 * 注意：这只是建议，不包含 orderId。
 * trading-engine 在确认执行后才生成 orderId。
 */
interface Instruction {
  /** 指令类型 */
  type: 'BUY' | 'SELL' | 'CLOSE' | 'CANCEL'
  /** 交易对 */
  symbol: string
  /** 建议数量（可选，策略可能不指定） */
  qty?: number
  /** 建议限价（可选，市价单不传） */
  price?: number
  /** 决策理由（人类可读） */
  reason: string
  /** 紧急程度 */
  urgency: 'immediate' | 'normal' | 'passive'
  /**
   * 幂等键，消费者据此去重。
   *
   * 格式：`{strategyId}:{type}:{symbol}:{触发事件标识}`
   * 同一触发事件下同一方向只产生一条指令，消费者按此键去重。
   * 例：`mean-revert-rsi:BUY:BTC/USD:candle_1719000000000`
   */
  idempotencyKey: string
}
```

### 7.4 运行诊断（DiagnosticEntry）

```typescript
/**
 * 运行诊断——用于观测和调试，不影响策略执行。
 */
interface DiagnosticEntry {
  /** 级别 */
  level: 'info' | 'warn' | 'error'
  /** 诊断码（用于告警聚合和搜索） */
  code: string
  /** 人类可读的消息 */
  message: string
  /** 发生时间戳 */
  timestamp: number
}
```

### 7.5 输出元信息

```typescript
interface OutputMetadata {
  /** 产出本次输出的策略 */
  strategyId: string
  /** 触发本次评估的事件 */
  triggerEvent: StrategyEventType
  /** 评估的标的 */
  symbol: string
  /** 评估耗时 (ms) */
  evaluationDurationMs: number
  /** 时间戳 (Unix ms) */
  timestamp: number
  /** 全链路追踪 ID */
  traceId: string
  /**
   * 策略级递增序号。
   *
   * 策略每次产出输出时自增，消费者可据此检测丢失或重复。
   * 首次输出为 1，stop 后重置。
   */
  sequence: number
}
```

---

## 8. 消费者职责边界

Strategy Runner 的职责止于输出结构化结果。以下职责由消费者承担：

| 职责 | 归属 | 理由 |
|------|------|------|
| 金额限制 | trading-engine / ai-orchestrator | Runner 不关心账户资金 |
| 价格偏离检查 | trading-engine | 下单时才知最新价 |
| 频率限制 | trading-engine | 跨策略合并控制更安全 |
| 持仓上限 | trading-engine | Runner 不持有全局持仓视图 |
| 人机环确认 | ai-orchestrator | 编排层职责 |
| 是否合并到已有仓位 | trading-engine | 只有执行层知道全局订单状态 |
| 通知推送 | apps/dashboard | UI 层职责 |
| 订单幂等去重 | trading-engine | 执行层标准能力 |
| 标的发现 | apps/scanner | 调用 Runner one-shot 模式 |

---

## 9. 数据流示例

### 9.1 Continuous 模式典型生命周期

```
1. 策略实现 Strategy 接口 → 策略放 `src/apps/crypto/server/src/strategies/mean-revert.ts`
2. Runner 启动 → registerStrategy(meanRevertStrategy) → status: registered
3. 用户通过 Scanner 扫全市场 → 选 3 个标的
4. Runner.attach('mean-revert', ['OKX:BTC-USDT-SWAP', ...])
5. Runner.activate('mean-revert') → status: active
6. 行情到达 → Runner 发 candle event → onEvent() 评估 → 输出 { signals, instructions }
7. 编排层收到 instructions，决策后发给 trading-engine
8. 可选：暂停策略 → pause() → status: paused
9. 可选：恢复 → resume() → status: active
10. 停止 → stop() → status: stopped
```

### 9.2 One-shot 模式（Scanner 使用）

```
用户 → Scanner HTTP API (POST /scan)
  → Scanner 构造 OneShotRequest { ruleIds: ['rsi-oversold'], symbols: [...], ... }
  → Runner.oneShot(request)
    → 从 PgDataStore 按时间范围拉取 K 线
    → 逐标的执行规则
    → 返回 OneShotResult { matched: [...] }
  → Scanner 返回匹配列表给用户
```

### 9.3 完整数据流

```
                                ╔════════════════╗
                                ║    Scanner     ║  apps/
                                ║ (one-shot调用) ║
                                ╚═══════╤════════╝
                                        │ OneShotRequest
                                        ▼
                      ┌──────────────────────────┐
                      │    Strategy Runner        │  strategy-signal/
                      │                           │
    ┌─────────────────┤  continuous: event-bus ──→ subscriptions 过滤
    │ PgDataStore     │  one-shot: 按请求拉数据               │
    │                 │      │                                ▼
    │                 │      │                    onEvent(event, ctx)
    │                 │      │                    (策略评估)
    │                 │      │                           │
    │                 │      │                           ▼
    │                 │      │                    StrategyOutput
    │                 │      │               { signals, instructions,
    │                 │      │                 diagnostics, metadata }
    │                 │      └──────────┬───────────────────────────┘
    │                 │                 │
    │                 │   ┌─────────────┼─────────────┐
    │                 │   ▼             ▼             ▼
    │                 │ ┌────────┐ ┌──────────┐ ┌──────────┐
    │                 │ │ai-orch.│ │trading-  │ │dashboard │
    │                 │ │决策+确认│ │engine    │ │监控展示   │
    └─────────────────┘ └────────┘ │订单执行   │ └──────────┘
                                   └──────────┘
```

---

## 10. 与架构总览的对应关系

本设计落实了 `architecture-overview.md` 中对 agent-engine（现 Strategy Runner）的以下定义：

| 架构定义 | 本设计对应 |
|---------|-----------|
| 策略注册 | §3.1 `Strategy` 接口 + `registry.ts` |
| 信号计算 | §4 事件系统 + §7.2 `SignalAssessment` |
| 信号→指令转换 | §7.3 `Instruction` + `onEvent` 返回 |
| 工具化接口（供编排层调用） | §6 Runner API（continuous + one-shot） |
| napi-rs 预留 | 接口定义对 TS 和 Rust 对称，后续可替换热点路径 |

---

## 11. 范围边界

### 11.1 Phase 2.1 范围内

- ✅ `Strategy` 接口定义 + `requiredSymbols` 标的约束
- ✅ `Indicator` 接口定义 + `indicatorRegistry`（内置 7 个指标）
- ✅ `Rule` 接口定义 + `ruleRegistry` + `registerRule()`（含冲突检测）
- ✅ 内置 Rule 实现（如 `rsi-oversold`，基于 `computeRSI` + 阈值判断）
- ✅ `StrategyContext.compute()` + `StrategyContext.evaluateRule()` 双入口
- ✅ `RuleContext.compute()` — Rule 内部调 indicator 的通道
- ✅ 规则插件机制基础（`src/apps/crypto/server/src/rules/` + 1 条示例用户规则）
- ✅ 策略注册表（`registry.ts`）
- ✅ 标的绑定管理（`symbol-manager.ts`：attach / updateSymbols / getSymbols）
- ✅ 生命周期状态机（五种状态 + 异常处理 + 激活前标的检查）
- ✅ 事件系统（candle / timer）
- ✅ Continuous 模式 API（§6.1）
- ✅ One-shot 模式 API + 完整实现（`runner.oneShot()`：PgDataStore 数据拉取 + 规则执行 + 结果聚合）
- ✅ `StrategyOutput` 输出结构（信号 + 指令 + 诊断 + 元信息）
- ✅ Fastify 服务骨架 + 路由
- ✅ 从 PgDataStore 消费 K 线数据
- ✅ 1 条示例策略实现（`src/apps/crypto/server/src/strategies/` 下）

**非功能性指标（Phase 2.1）：**

| 指标 | 目标值 | 说明 |
|------|--------|------|
| 单策略评估延迟 (p50) | < 50ms | 从事件推送到 `onEvent` 返回的时间 |
| 单策略评估延迟 (p99) | < 200ms | 含 `onActivate`/`onPause` 等钩子 |
| 并发策略数 | 10 条 | Phase 2.1 不做硬限制，10 条为性能测试基准 |
| 启动时间 | < 2s | 含策略注册和首次数据加载 |
| 内存占用（10 策略） | < 256MB | 含 K 线历史缓存 |

### 11.2 Phase 2.1 范围外

- ❌ ws-subscription 实时行情（Phase 3）
- ❌ NATS 事件总线集成
- ❌ 策略热加载
- ❌ 策略间通信（custom event）
- ❌ order_update / position_update 事件（需 trading-engine 就绪）
- ❌ signal 事件类型支持（Phase 3：Scanner 产出的信号跨策略传递）
- ❌ Rust napi-rs 性能优化（Phase 3）
- ❌ AI/LLM 集成（Phase 4）
- ❌ 多用户策略隔离（策略当前为代码，未来可升到 DB 做多用户配置化）

---

## 12. 待定事项

1. **输出传输方式**：Phase 2.1 使用回调还是 NATS？（初期建议回调，Phase 3 升级到 NATS）
2. **策略配置持久化**：策略参数存哪里？（建议 JSON 文件或 SQLite，不引入额外依赖）
3. **同时运行策略数量上限**：建议 Phase 2.1 不做硬限制，靠性能测试确定
4. **custom event 的命名规范**：暂不定义，后续按需
5. **策略间数据共享**：多策略访问同一份行情数据时，Runner 如何避免重复查询 `PgDataStore`？建议 `data-provider.ts` 内置去重/缓存层，Phase 2.1 可暂用简单 `Map` 实现，后续升级到 LRU 缓存。
6. **Scanner 现有代码迁移**：Scanner 当前在 `strategy-signal/scanner/` 且自己执行规则。迁移到 `apps/scanner/` 并改用 Runner one-shot 模式的工作量待评估。
   > **实施依赖**：Phase 2.1 完成 `oneShot()` 的完整实现（含 PgDataStore 数据拉取 + 规则执行）后，Scanner 迁移方可启动。建议 Scanner 迁移作为 Phase 2.2 独立子任务。
