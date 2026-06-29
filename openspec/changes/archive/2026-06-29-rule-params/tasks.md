## 1. 共享类型：ParamDef 定义

- [x] 1.1 创建 `src/shared/core-types/src/rules.ts`，定义 `ParamDef` 接口并导出
- [x] 1.2 在 `src/shared/core-types/src/index.ts` 中 re-export ParamDef
- [x] 1.3 在 `src/strategy-signal/strategy-runner/src/rules/types.ts` 中为 `Rule` 接口新增 `paramsSchema?: ParamDef[]`

## 2. 后端：8 条规则补 paramsSchema

- [x] 2.1 `rsi-oversold.ts` — period/threshold number params
- [x] 2.2 `macd-golden-cross.ts` — fast/slow/signal number params
- [x] 2.3 `macd-death-cross.ts` — fast/slow/signal number params
- [x] 2.4 `bollinger-touch.ts` — period/multiplier number params
- [x] 2.5 `rising-structure-v2.ts` — 已实现
- [x] 2.6 `falling-structure-v2.ts` — 已实现
- [x] 2.7 `rising-structure.ts` — period/swingMode 参数
- [x] 2.8 `falling-structure.ts` — period/swingMode 参数

## 3. 后端：/api/rules 端点返回 paramsSchema

- [x] 3.1 `crypto/server/src/index.ts` — `/api/rules` 响应含 `paramsSchema`
- [x] 3.2 `a-shares/server/src/index.ts` — 同上

## 4. 前端：RuleMeta + RulePicker 参数面板

- [x] 4.1 `shared/ui/src/types.ts` — `RuleMeta` 新增 `paramsSchema?: ParamDef[]`
- [x] 4.2 `shared/ui/src/components/RulePicker.tsx` — 完整实现（checkbox/select/number 控件）
- [x] 4.3 `RulePicker.test.tsx` — 7 个参数面板渲染/交互测试全部通过

## 5. 前端：ScannerPage 对接参数状态

- [x] 5.1 `src/apps/crypto/web/src/ScannerPage.tsx` — 新增 `ruleParams` state，传入 RulePicker，scanAllStream 传 params
- [x] 5.2 `src/apps/crypto/web/src/api/scan.ts` — `scanAllStream` 请求体 params 取自 ruleParams
- [x] 5.3 `src/apps/a-shares/web/src/ScannerPage.tsx` — 同 5.1
- [x] 5.4 `src/apps/a-shares/web/src/api/scan.ts` — 同 5.2
- ~~5.5 `src/apps/dashboard/web/src/App.tsx` — 已删除（dashboard app 已移除）~~
- ~~5.6 `src/apps/dashboard/web/src/api/scan.ts` — 已删除（dashboard app 已移除）~~
- [x] 5.7 更新 2 个 app（crypto + a-shares）的测试文件，适配新参数逻辑

## 6. 编译与全量测试

- [x] 6.1 `pnpm --filter @hon/edgeloop/strategy-runner build` + `pnpm --filter @hon/edgeloop/crypto-server build` ✅
- [x] 6.2 `pnpm --filter @hon/edgeloop/shared-ui test` ✅ 44 passed
- [x] 6.3 `pnpm --filter @hon/edgeloop/crypto-ui test` ✅ 39 passed
- [x] 6.4 `pnpm --filter @hon/edgeloop/a-shares-ui test` ✅ 9 passed
- ~~6.5 `pnpm --filter @hon/edgeloop/scanner-ui test` — 已删除（dashboard app 已移除）~~
- [x] 6.6 重启 server 验证 `/api/rules` 返回 paramsSchema ✅
