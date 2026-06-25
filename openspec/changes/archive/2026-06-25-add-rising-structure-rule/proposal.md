## Why

当前 crypto server 的规则模版中缺少一个专注于上升结构（HH/HL）检测的规则。内置 `market-structure` 规则虽然能检测上升趋势，但它同时覆盖上升、下降、震荡三种状态，用户需要一条更聚焦的规则来专门识别"更高高点+更高低点"的上升结构模式。

## What Changes

- 在 `src/apps/crypto/server/src/rules/` 下新增 `rising-structure` 规则模版
- 该模版通过 `ctx.evaluateRule()` 调用内置 `market-structure` 规则，当检测到上升趋势（HH/HL 主导）时输出信号
- 在 `src/apps/crypto/server/src/index.ts` 中注册 `rising-structure` 规则，并加入 `CRYPTO_RULE_IDS`
- 新增对应的单元测试

## Capabilities

### New Capabilities
- `apps--crypto--rising-structure`: 上升结构规则模版，通过 HH/HL 检测识别上升趋势

### Modified Capabilities

无。不修改任何已有 spec 定义的行为。

## Impact

| 范围 | 影响 |
|------|------|
| 新增文件 | `src/apps/crypto/server/src/rules/rising-structure.ts` — 规则实现 |
| 新增文件 | `src/apps/crypto/server/src/rules/rising-structure.test.ts` — 测试 |
| 修改文件 | `src/apps/crypto/server/src/index.ts` — import + register + CRYPTO_RULE_IDS |
| API 行为 | 无变化（`GET /api/rules` 会多返回一条规则） |
| 依赖 | 无新增依赖 |
