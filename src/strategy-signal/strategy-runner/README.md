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

## 关联文档

- [Strategy Runner 设计规范](../../docs/superpowers/specs/2026-06-21-strategy-runner-design.md)
- [系统架构总览](../../openspec/specs/global/architecture-overview.md)
