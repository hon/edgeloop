## 1. 实现上升结构规则模版

- [x] 1.1 创建 `src/apps/crypto/server/src/rules/rising-structure.ts`，实现调用 market-structure 的上升结构检测逻辑
- [x] 1.2 在 `src/apps/crypto/server/src/index.ts` 中 import 并注册 rising-structure 规则，加入 CRYPTO_RULE_IDS

## 2. 测试

- [x] 2.1 创建 `src/apps/crypto/server/src/rules/rising-structure.test.ts`，覆盖上升趋势、下降趋势、震荡、数据不足四种场景
- [x] 2.2 运行 `pnpm --filter @hon/edgeloop/crypto-server test` 确保测试通过
