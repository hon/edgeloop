## Design

下降结构规则模版——与上升结构规则对称：
- 调用 `ctx.evaluateRule('market-structure', candles, {})`（默认参数）
- 当 `result.value < 0`（下降趋势）时输出信号
- `type: 'template'`
- evidence 改写为 `"下降结构：LH/LL 主导（...）"`

## Decisions

### 决策 1：透传 market-structure 的下降趋势结果

与上升结构相同的模式：只筛选方向，不做二次计算。对齐 `value < 0` 判断。

### 决策 2：注册位置

- `src/index.ts` import + register + 加入 CRYPTO_RULE_IDS

## Risks / Trade-offs

同上升结构规则。
