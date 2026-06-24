## 1. Rule 接口新增 type 字段

- [x] 1.1 在 `src/strategy-signal/strategy-runner/src/rules/types.ts` 的 Rule 接口中添加可选的 `type?: 'template'` 字段

## 2. 实现 oversold-bounce 规则模版

- [x] 2.1 新建 `src/strategy-signal/strategy-runner/src/rules/builtin/oversold-bounce.ts`，实现 RSI 超卖 + MACD 金叉组合逻辑
- [x] 2.2 在 `src/strategy-signal/strategy-runner/src/rules/index.ts` 中导入并注册 `oversoldBounceRule`

## 3. API 返回 type 字段

- [x] 3.1 修改 `src/strategy-signal/strategy-runner/src/server/runner-routes.ts` 的 `/api/rules` 处理函数，在返回结果中包含 `r.type` 字段

## 4. 前端按 type 分组展示

- [x] 4.1 在 `src/apps/crypto/web/src/types.ts` 和 `src/shared/ui/src/types.ts` 的 RuleMeta 接口中添加可选的 `type?: string` 字段
- [x] 4.2 修改 shared-ui RulePicker 组件，将规则按 `type` 分为"扫描规则"和"规则模版"两组展示
