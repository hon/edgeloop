## Why

与上升结构（HH/HL）对称，需要一条专注于下降结构（LH/LL）检测的规则模版，用于在前端规则菜单中作为独立的"下降结构"选项。

## What Changes

- 在 `src/apps/crypto/server/src/rules/` 下新增 `falling-structure` 规则模版
- 通过 `ctx.evaluateRule()` 调用内置 `market-structure` 规则，当检测到下降趋势（LH/LL 主导）时输出信号
- 在 `src/apps/crypto/server/src/index.ts` 中注册并加入 `CRYPTO_RULE_IDS`
- 新增对应的单元测试

## Capabilities

### New Capabilities
- `apps--crypto--falling-structure`: 下降结构规则模版，通过 LH/LL 检测识别下降趋势

### Modified Capabilities

无。

## Impact

| 范围 | 影响 |
|------|------|
| 新建 | `src/apps/crypto/server/src/rules/falling-structure.ts` |
| 新建 | `src/apps/crypto/server/src/rules/falling-structure.test.ts` |
| 修改 | `src/apps/crypto/server/src/index.ts` — import + register + CRYPTO_RULE_IDS |
