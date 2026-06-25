# @hon/edgeloop/strategy-runner

策略运行时框架。提供策略注册、事件驱动评估、Indicator/Rule 分层计算、Continuous/One-shot 双模式。

## 快速开始

```ts
import { RunnerService, createLifecycle, createSymbolManager, createEventBus, createOutputEmitter } from '@hon/edgeloop/strategy-runner'

const runner = new RunnerService({
  lifecycle: createLifecycle(),
  symbolManager: createSymbolManager(),
  eventBus: createEventBus(),
  emitter: createOutputEmitter(),
})

runner.registerStrategy({ id: 'my-strat', name: 'My Strategy', ... })
runner.attach('my-strat', ['OKX:BTC-USDT-SWAP'])
await runner.activate('my-strat')
```

## API 概览

| 类/函数 | 说明 |
|---------|------|
| `RunnerService` | Continuous 模式编排——策略注册、生命周期、事件处理 |
| `runOneShot(store, request)` | 一次性扫描（Scanner 使用） |
| `createLifecycle()` | 策略生命周期状态机 |
| `createSymbolManager()` | 标的绑定管理 |
| `createEventBus()` | 事件总线（按 type/symbol/interval 过滤） |
| `createOutputEmitter()` | 回调式输出发射器 |
| `createStrategyContext(opts)` | 策略上下文（compute / evaluateRule） |
| `registerIndicator(ind)` | 注册指标 |
| `registerRule(rule)` | 注册规则（含冲突检测） |
| `registerBuiltinIndicators()` | 注册 7 个内置指标 |
| `registerBuiltinRules()` | 注册内置规则 |

## 内置指标

| ID | 名称 | 说明 |
|----|------|------|
| `sma` | 简单移动平均 | SMA(close, period) |
| `ema` | 指数移动平均 | EMA(close, period) |
| `rsi` | 相对强弱指标 | RSI(close, period=14) |
| `macd` | MACD | DIF/DEA/柱 |
| `bollinger` | 布林带 | 上轨值 |
| `atr` | 平均真实波幅 | ATR(period=14) |
| `volume` | 成交量统计 | 相对变化率 |

## 内置规则

### 基础规则
| ID | 名称 | 说明 |
|----|------|------|
| `rsi-oversold` | RSI 超卖 | RSI 低于阈值时触发超卖信号 |
| `macd-golden-cross` | MACD 金叉 | MACD 柱由负转正时触发金叉信号 |
| `macd-death-cross` | MACD 死叉 | MACD 柱由正转负时触发死叉信号 |
| `bollinger-touch` | 布林带触及 | 收盘价触及布林带上轨（看空）或下轨（看多）时触发信号 |
| `market-structure` | 市场结构 | 通过 Zigzag 摆动点检测上升趋势（LONG）、下降趋势（SHORT）、震荡区间（NEUTRAL） |
| `bos` | 结构破坏 | 检测趋势结构破坏（BoS），向上突破看多，向下突破看空 |

## Library 入口

通过 `@hon/edgeloop/strategy-runner/dist/lib` 导入纯类型和注册函数，在应用层实现自定义规则和策略：

```ts
import { registerRule, registerBuiltinIndicators, registerBuiltinRules } from '@hon/edgeloop/strategy-runner/dist/lib'
import type { Rule, RuleContext, RuleJudgement } from '@hon/edgeloop/strategy-runner/dist/lib'

// 注册内置指标和规则（幂等）
registerBuiltinIndicators()
registerBuiltinRules()

// 注册自定义规则
registerRule({ id: 'my-rule', name: '...', description: '...', evaluate(candles, params, ctx) { ... } })
```

Library 入口仅导出类型和注册函数，不含服务端启动逻辑（`main()`、`RunnerService`、`PgDataStore` 等），导入无副作用。

> **规则模版**（如 `oversold-bounce`）已迁移至 `@hon/edgeloop/crypto-server`。参见 [crypto server README](../../apps/crypto/server/README.md)。

## 关联文档

- [Strategy Runner 规范](../../openspec/specs/strategy-signal--strategy-runner/spec.md)
- [规则模版规范](../../openspec/changes/add-rule-templates/specs/strategy-signal--strategy-runner--rule-templates/spec.md)
- [系统架构总览](../../openspec/specs/global/architecture-overview.md)
