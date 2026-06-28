## 1. RuleContext 加 symbol

- [ ] 1.1 `rules/types.ts` — RuleContext 新增 `symbol?: string`
- [ ] 1.2 `core/context.ts` — createRuleContext 新增 symbol 参数，递归透传
- [ ] 1.3 `server/one-shot-service.ts` — runOneShot 逐标的将 symbol 传入 createRuleContext

## 2. ParamDef 扩展 + RulePicker checkbox

- [ ] 2.1 `shared/core-types/src/rules.ts` — ParamDef.type 加 'checkbox'，default 类型加 boolean
- [ ] 2.2 `shared/ui/src/components/RulePicker.tsx` — renderParamInput 增加 checkbox 分支

## 3. 3 条 A 股规则

- [ ] 3.1 创建 `rules/custom/a-shares/board-select.ts` — 板块选择规则
- [ ] 3.2 创建 `rules/custom/a-shares/limit-up.ts` — 涨停检测规则
- [ ] 3.3 创建 `rules/custom/a-shares/price-gain-range.ts` — 涨幅区间规则
- [ ] 3.4 创建 `rules/custom/a-shares/index.ts` — register function + export

## 4. 注册与导出

- [ ] 4.1 `strategy-runner/src/lib.ts` — re-export registerASharesRules
- [ ] 4.2 `server/one-shot-service.ts` — ensureInitialized 调用 registerASharesRules
- [ ] 4.3 `apps/a-shares/server/src/index.ts` — 启动时调用 registerASharesRules，A_SHARES_RULE_IDS 加 3 条规则

## 5. 板块选择默认选中

- [ ] 5.1 `apps/a-shares/web/src/ScannerPage.tsx` — fetchRules 后默认选中 board-select 及其默认参数

## 6. 编译与测试

- [ ] 6.1 `pnpm --filter @hon/edgeloop/strategy-runner build`
- [ ] 6.2 `pnpm --filter @hon/edgeloop/a-shares-server build`
- [ ] 6.3 `pnpm --filter @hon/edgeloop/shared-ui test`
- [ ] 6.4 `pnpm --filter @hon/edgeloop/a-shares-ui test`
- [ ] 6.5 重启 a-shares-server 验证 `/api/rules` 返回新规则
