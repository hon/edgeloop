## 1. 共享类型：ParamDef 定义

- [ ] 1.1 创建 `src/shared/core-types/src/rules.ts`，定义 `ParamDef` 接口并导出
- [ ] 1.2 在 `src/shared/core-types/src/index.ts` 中 re-export ParamDef
- [ ] 1.3 在 `src/strategy-signal/strategy-runner/src/rules/types.ts` 中为 `Rule` 接口新增 `paramsSchema?: ParamDef[]`（从 `@hon/edgeloop-types` 导入）

## 2. 后端：8 条规则补 paramsSchema

- [ ] 2.1 `src/strategy-signal/strategy-runner/src/rules/builtin/rsi-oversold.ts` — 加 paramsSchema
- [ ] 2.2 `src/strategy-signal/strategy-runner/src/rules/builtin/macd-golden-cross.ts` — 加 paramsSchema
- [ ] 2.3 `src/strategy-signal/strategy-runner/src/rules/builtin/macd-death-cross.ts` — 加 paramsSchema
- [ ] 2.4 `src/strategy-signal/strategy-runner/src/rules/builtin/bollinger-touch.ts` — 加 paramsSchema
- [ ] 2.5 `src/strategy-signal/strategy-runner/src/rules/custom/crypto/rising-structure-v2.ts` — 加 paramsSchema
- [ ] 2.6 `src/strategy-signal/strategy-runner/src/rules/custom/crypto/falling-structure-v2.ts` — 加 paramsSchema
- [ ] 2.7 `src/strategy-signal/strategy-runner/src/rules/custom/crypto/rising-structure.ts` — 加 paramsSchema
- [ ] 2.8 `src/strategy-signal/strategy-runner/src/rules/custom/crypto/falling-structure.ts` — 加 paramsSchema

## 3. 后端：/api/rules 端点返回 paramsSchema

- [ ] 3.1 `src/apps/crypto/server/src/index.ts` — `/api/rules` 响应 map 中加入 `paramsSchema: r.paramsSchema`
- [ ] 3.2 `src/apps/a-shares/server/src/index.ts` — 同上

## 4. 前端：RuleMeta + RulePicker 参数面板

- [ ] 4.1 `src/shared/ui/src/types.ts` — `RuleMeta` 新增 `paramsSchema?: ParamDef[]`
- [ ] 4.2 `src/shared/ui/src/components/RulePicker.tsx` — 新增 `ruleParams` / `onParamChange` props，renderRuleItem 中展开参数面板
- [ ] 4.3 更新 `src/shared/ui/src/components/RulePicker.test.tsx` — 新增参数面板渲染/交互测试

## 5. 前端：ScannerPage 对接参数状态

- [ ] 5.1 `src/apps/crypto/web/src/ScannerPage.tsx` — 新增 `ruleParams` state，传入 RulePicker，scanAllStream 传 params
- [ ] 5.2 `src/apps/crypto/web/src/api/scan.ts` — `scanAllStream` 请求体 params 取自 ruleParams
- [ ] 5.3 `src/apps/a-shares/web/src/ScannerPage.tsx` — 同 5.1
- [ ] 5.4 `src/apps/a-shares/web/src/api/scan.ts` — 同 5.2
- [ ] 5.5 `src/apps/dashboard/web/src/App.tsx` — 同 5.1
- [ ] 5.6 `src/apps/dashboard/web/src/api/scan.ts` — 同 5.2
- [ ] 5.7 更新 3 个 app 的测试文件，适配新参数逻辑

## 6. 编译与全量测试

- [ ] 6.1 `pnpm --filter @hon/edgeloop/strategy-runner build` + `pnpm --filter @hon/edgeloop/crypto-server build`
- [ ] 6.2 `pnpm --filter @hon/edgeloop/shared-ui test`
- [ ] 6.3 `pnpm --filter @hon/edgeloop/crypto-ui test`
- [ ] 6.4 `pnpm --filter @hon/edgeloop/a-shares-ui test`
- [ ] 6.5 `pnpm --filter @hon/edgeloop/scanner-ui test`
- [ ] 6.6 重启 crypto-server 验证 `/api/rules` 返回 paramsSchema
