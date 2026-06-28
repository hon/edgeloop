## Context

A 股需要专属规则，但当前 RuleContext 不传递 symbol，导致 `evaluate()` 不知道自己在扫哪个股票。需要最小改动地打通这条链路。

## Goals / Non-Goals

**Goals:**
- RuleContext 传递 symbol（最小改动：加可选字段，向后兼容）
- 3 条新规则可用，带 paramsSchema
- 板块选择默认选中

**Non-Goals:**
- 不修改 Rule.evaluate 签名
- 不引入新依赖

## Decisions

**1. symbol 传递方式：RuleContext.symbol**

`RuleContext` 新增 `symbol?: string`。`createRuleContext(depth, maxDepth, symbol)` 第三个参数可选。递归创建子 context 时透传。

**2. 板块检测：symbol code 前缀**

| 前缀 | 板块 | 涨跌幅 |
|------|------|--------|
| 60xxxx | 主板 | 10% |
| 00xxxx | 主板 | 10% |
| 30xxxx | 创业板 | 20% |
| 688xxx | 科创板 | 20% |

**3. 涨停算法**

```ts
const prevClose = candles[candles.length - 2].close
const todayHigh = candles[candles.length - 1].high
const ratio = segment === 'main' ? 0.10 : 0.20
const limitPrice = Math.round(prevClose * (1 + ratio) * 100) / 100
return todayHigh >= limitPrice  // 触及涨停
```

**4. ParamDef checkbox 类型**

```ts
type: 'number' | 'select' | 'checkbox'
```

渲染 `<input type="checkbox">`，值 `boolean`。
