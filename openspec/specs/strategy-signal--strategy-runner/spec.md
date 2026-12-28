# Strategy Runner 规范

> 对应 `src/strategy-signal/strategy-runner/` | 来源：`docs/superpowers/specs/2026-06-21-strategy-runner-design.md`（修订 6）

---

## Purpose

Strategy Runner 是 `src/strategy-signal/strategy-runner/` 的领域计算组件，负责策略注册与生命周期管理、事件驱动评估、指标与规则计算、连续盯盘及 one-shot 扫描输出。

## Requirements

### Requirement: Strategy 注册契约

Strategy Runner SHALL 定义 `Strategy` 接口作为策略注册的最小契约。策略实现者只需提供 `id`、`name`、`description`、`requiredSymbols`、`subscriptions`、`onEvent` 和可选的四个生命周期钩子。Runner 不关心策略内部如何评估信号、如何产出指令。

#### Scenario: 策略注册并激活

- **WHEN** 调用 `registerStrategy(strategy)` 注册一条 ID 为 `"mean-revert"` 的策略
- **AND** 调用 `attach("mean-revert", ["BTC/USDT"])` 绑定标的
- **AND** 调用 `activate("mean-revert")`
- **THEN** 策略状态 SHALL 为 `active`
- **AND** Runner SHALL 开始按 `subscriptions` 声明推送事件到 `onEvent`

#### Scenario: 标的不足时拒绝激活

- **WHEN** 策略 `requiredSymbols` 为 `"single"` 且未 attach 任何标的
- **AND** 调用 `activate(strategyId)`
- **THEN** Runner SHALL 抛出错误，拒绝激活

---

### Requirement: 事件驱动评估

Runner SHALL 通过事件系统向策略推送数据。Phase 2.1 支持 `CandleEvent`（新 K 线闭合时）和 `TimerEvent`（定时心跳）。策略通过 `subscriptions` 声明所需事件类型和可选过滤条件（`interval`、`historyDepth`）。

#### Scenario: K 线事件推送

- **WHEN** 新 K 线闭合
- **THEN** Runner SHALL 构造 `CandleEvent`，包含 `symbol`、`interval`、`candle`（当前 K 线）和 `history`（最近 N 根历史 K 线，深度由 `historyDepth` 决定）

#### Scenario: 事件按标的过滤

- **WHEN** 策略 attach 的标的为 `["BTC/USDT"]`
- **AND** 行情推送 `ETH/USDT` 的 K 线事件
- **THEN** Runner SHALL NOT 将该事件推送给该策略

---

### Requirement: Indicator 纯计算层

Runner SHALL 提供 `Indicator` 接口和 7 个内置指标（SMA、EMA、RSI、MACD、Bollinger、ATR、Volume）。Indicator 仅做纯计算——接收 K 线序列，返回数值序列，不做判断。

#### Scenario: 策略通过 context 调用指标

- **WHEN** 策略在 `onEvent` 中调用 `ctx.compute('rsi', candles, { period: 14 })`
- **THEN** Runner SHALL 返回 `IndicatorResult`，包含 `values`（RSI 值数组）和 `latest`（最新值）

---

### Requirement: Rule 判断层

Runner SHALL 提供 `Rule` 接口和注册表 `ruleRegistry`。Rule 内部组合 Indicator 计算和条件逻辑，输出 `RuleJudgement`（含 `verdict`、`confidence`、`evidence`）。内置 `rsi-oversold` 规则。

#### Scenario: 策略通过 context 调用规则

- **WHEN** 策略在 `onEvent` 中调用 `ctx.evaluateRule('rsi-oversold', candles, { period: 14, threshold: 30 })`
- **THEN** Runner SHALL 返回 `RuleJudgement`（RSI < 30 时 `verdict='LONG'`）或 `null`（不匹配）

#### Scenario: 用户注册自定义规则

- **WHEN** 用户调用 `registerRule(rule)` 注册一条实现 `Rule` 接口的规则
- **AND** 该规则的 `id` 未与已有规则冲突
- **THEN** 注册成功
- **WHEN** `id` 与已有规则冲突
- **THEN** `registerRule` SHALL 抛出错误

---

### Requirement: 生命周期状态机

Runner SHALL 管理策略的五种生命周期状态：`registered → active ⇄ paused → stopped`，`error` 为自动过渡状态。

#### Scenario: 正常生命周期流转

- **WHEN** 策略处于 `registered` 状态
- **AND** 调用 `activate()` 且标的条件满足
- **THEN** 状态变为 `active`
- **WHEN** 调用 `pause()`
- **THEN** 状态变为 `paused`
- **WHEN** 调用 `resume()`
- **THEN** 状态变为 `active`
- **WHEN** 调用 `stop()`
- **THEN** 状态变为 `stopped`（终态）

#### Scenario: onEvent 异常自动进入 error

- **WHEN** 策略 `onEvent` 抛出异常
- **THEN** Runner SHALL 捕获异常，状态变为 `error`
- **AND** SHALL 记录错误计数
- **AND** 若连续错误数 < `maxConsecutiveErrors`（默认 3），等待后尝试恢复为 `active`
- **AND** 若连续错误数 >= `maxConsecutiveErrors`，自动变为 `stopped`

---

### Requirement: 标的绑定管理

策略不硬编码标的。标的由应用层通过 `attach(strategyId, symbols)` 注入。Runner 按 attached 标的从 PgDataStore 获取对应 K 线数据。

#### Scenario: 标的注入与更换

- **WHEN** 调用 `attach("strat", ["BTC/USDT", "ETH/USDT"])`
- **THEN** Runner SHALL 订阅这两个标的的 K 线
- **WHEN** 调用 `updateSymbols("strat", ["SOL/USDT"])`
- **THEN** Runner SHALL 停旧订阅、开新订阅

---

### Requirement: Continuous 模式 API

Runner SHALL 提供 Continuous 模式 API，供编排层进行实盘盯盘。API 包括：策略注册/注销、标的绑定/更换、生命周期控制（activate/pause/resume/stop）、状态查询、规则注册。

#### Scenario: 编排层控制策略运行

- **WHEN** 编排层通过 HTTP 调用 `POST /api/strategies` 注册策略
- **AND** 调用 `POST /api/strategies/:id/attach` 绑定标的
- **AND** 调用 `POST /api/strategies/:id/activate` 激活
- **THEN** 策略开始运行并产出 `StrategyOutput`
- **AND** `GET /api/strategies/:id` 返回当前状态

---

### Requirement: One-shot 扫描模式

Runner SHALL 提供 `runOneShot(store, request)` 函数和 `POST /api/one-shot` 端点，供 Scanner / 回测使用。一次性拉取指定时间范围的 K 线，逐标的执行规则，返回通过所有规则（AND 逻辑）的标的列表。

#### Scenario: Scanner 调用 one-shot

- **WHEN** 调用 `POST /api/one-shot` 传入 `OneShotRequest { ruleIds: ['rsi-oversold'], symbols: [...], interval: '1h', from, to }`
- **THEN** Runner 从 PgDataStore 拉取 K 线
- **AND** 逐标的执行 `rsi-oversold` 规则
- **AND** 返回 `OneShotResult`，含匹配的标的列表和扫描耗时

#### Scenario: 查询窗口超限拒绝

- **WHEN** `(to - from)` 超过 7 天
- **THEN** Runner SHALL 抛出 `RangeError`

---

### Requirement: 输出结构

Runner SHALL 产出 `StrategyOutput` 结构，包含四部分：`signals`（信号评估详情）、`instructions`（策略建议的交易指令）、`diagnostics`（运行诊断）、`metadata`（元信息）。

#### Scenario: 策略产出指令进入输出

- **WHEN** 策略 `onEvent` 返回 `Instruction { type: 'BUY', symbol: 'BTC/USDT', qty: 0.01, ... }`
- **THEN** Runner SHALL 将指令放入 `StrategyOutput.instructions`
- **AND** 通过 `OutputEmitter` 发射给消费者

#### Scenario: 输出序号递增

- **WHEN** 策略第 N 次产出输出
- **THEN** `metadata.sequence` SHALL 为 N（首次为 1，stop 后重置）

---

### Requirement: 数据边界

Runner 是市场数据总线，不是万物数据总线。Runner SHALL 仅提供交易基础设施数据：K 线（CandleEvent）、当前持仓（PositionUpdateEvent，Phase 3）、订单状态（OrderUpdateEvent，Phase 3）、定时心跳（TimerEvent）、技术指标（ctx.compute）。策略 SHALL 自行 import 外部世界数据（情绪、新闻、日历、社交热度等）。

#### Scenario: 策略自主获取外部数据

- **WHEN** 策略需要市场情绪数据（如恐惧贪婪指数）
- **THEN** 策略 SHALL 自行 `import` 外部 API，不由 Runner 提供
