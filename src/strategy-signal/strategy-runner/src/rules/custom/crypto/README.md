# Crypto 域自定义规则

> 加密币市场专用的规则模版，通过 `ctx.evaluateRule()` 组合内置基础规则。

## 规则清单

| ID | 名称 | 依赖规则 | 说明 |
|----|------|---------|------|
| `oversold-bounce` | 超卖反弹 | rsi-oversold, macd-golden-cross | RSI 超卖 + MACD 金叉组合信号 |
| `rising-structure` | 上升结构 | market-structure | HH/HL 主导的上升结构 |
| `falling-structure` | 下降结构 | market-structure | LH/LL 主导的下降结构 |

## 注册方式

Runner 启动时调用 `registerCryptoRules()`：

```ts
// strategy-runner/src/server/index.ts
import { registerCryptoRules } from '../rules/custom/crypto'
registerCryptoRules()
```

## 未来方向

- 当前采用方案 A（`custom/<domain>/` 目录结构）
- 当规则数量增长或有独立发版需求时，可拆为独立包（方案 C）：`src/strategy-signal/strategy-runner-crypto-rules/`
- 其他市场（A 股、外汇）同理：`custom/stock/`、`custom/forex/`

## 关联文档

- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
- [规则模版规范](../../../../openspec/changes/archive/2026-06-24-add-rule-templates/specs/strategy-signal--strategy-runner--rule-templates/spec.md)
