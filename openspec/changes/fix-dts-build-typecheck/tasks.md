# Tasks

## 1. 类型包与 DTS 构建链

- [x] 1.1 删除 `src/shared/core-types/src/user.ts` 的 `declare module 'fastify'` 增强块与未使用的 `import type { FastifyRequest }`（增强由 `@hon/edgeloop-shared-auth` 单点提供），验证：`pnpm --filter @hon/edgeloop-types build` 成功且 `grep -c "fastify" src/shared/core-types/src/user.ts` 为 0
- [x] 1.2 验证 `@hon/edgeloop-shared-auth` 构建产物保留 Fastify 增强，验证：`pnpm --filter @hon/edgeloop-shared-auth build` 成功且 `grep -q "declare module 'fastify'" src/shared/auth/dist/index.d.ts`；若产物未保留，按 design.md 风险缓解把增强移到被入口 import 的独立模块后再验证
- [x] 1.3 修复 `src/data-storage/sync-engine/src/sink/writer.ts:391` 的 `sql.json(r.metadata)` 类型（在 postgres.js 边界用 `JSONValue` 转换），并在 `src/data-storage/sync-engine/package.json` 增加 `"typecheck": "tsc --noEmit"`，验证：`pnpm --filter @hon/edgeloop-market-data-sync typecheck` 与 `pnpm --filter @hon/edgeloop-market-data-sync build` 均 exit 0
- [x] 1.4 验证 `@hon/edgeloop-market-data`、`@hon/edgeloop-shared-auth`、`@hon/edgeloop-strategy-runner` 的 DTS 级联失败已消除，验证：三包各自 `pnpm --filter <pkg> build` exit 0，且 `src/strategy-signal/strategy-runner/dist/lib.d.ts` 存在

## 2. 各包 typecheck 修复

- [x] 2.1 `src/shared/ui/tsconfig.json` 增加 `"lib": ["ES2023", "DOM", "DOM.Iterable"]`，验证：`pnpm --filter @hon/edgeloop-shared-ui typecheck` exit 0
- [x] 2.2 `src/apps/admin/web/tsconfig.json` 增加 `"ignoreDeprecations": "6.0"`，验证：`pnpm --filter @hon/edgeloop-admin typecheck` exit 0
- [x] 2.3 `src/services/scanner/server/scanner-service.ts` 的 `performScanStreamed` 请求类型补 `& { nameMap?: Map<string, string> }`（与 `performScan` 一致），验证：`pnpm --filter @hon/edgeloop-service-scanner typecheck` exit 0
- [x] 2.4 给 `src/strategy-signal/strategy-runner/src/rules/` 下 8 个测试文件（`builtin/bos.test.ts`、`builtin/market-structure.test.ts`、`builtin/market-structure-v2.test.ts`、`builtin/rsi-oversold.test.ts`、`custom/a-shares/board-select.test.ts`、`custom/a-shares/limit-up.test.ts`、`custom/a-shares/price-gain-range.test.ts`、`custom/a-shares/price-range.test.ts`）的 ctx mock 补 `evaluateRule: () => null`，验证：`pnpm --filter @hon/edgeloop-strategy-runner typecheck` exit 0；且 `pnpm --filter @hon/edgeloop-strategy-runner test` 仅剩既有失败 `market-structure-v2.test.ts` 的「无 CHoCH 时退化为全量分析」
- [x] 2.5 修复 `src/ai-orchestrator/server` 的剩余类型错误（含 `routes/admin.ts` TS2352 转换、`routes/admin-records.test.ts` TS2749 `SyncRecordManager` 当类型用、`routes/market.ts` ErrnoException 字段、`routes/auth.ts` TS2322 等，逐项按 `typecheck` 输出收尾；不使用 `as any`/`@ts-ignore`），验证：`pnpm --filter @hon/edgeloop-orchestrator typecheck` exit 0
- [x] 2.6 逐包收尾剩余 typecheck 错误（`market-data`、`shared/auth`、`services/trading`、`strategy-runner`、`apps/a-shares-server`、`apps/crypto-server`、`apps/a-shares-web`、`apps/crypto-web` 等），验证：`pnpm -r --no-bail typecheck` exit 0 且无 `error TS` 输出

## 3. 根入口与门禁验证

- [x] 3.1 根 `package.json` 的 `typecheck` 脚本改为 `pnpm build && pnpm -r --no-bail typecheck`，验证：`pnpm typecheck` exit 0
- [x] 3.2 验证 spec 的全量构建场景：`pnpm build` exit 0，且 `@hon/edgeloop-types`、`@hon/edgeloop-market-data`、`@hon/edgeloop-shared-auth`、`@hon/edgeloop-market-data-sync`、`@hon/edgeloop-strategy-runner` 的 `dist/` 下均存在 `.d.ts` 文件
- [x] 3.3 验证未用压制手段消除类型错误：`git diff` 中新增行无 `as any`、`@ts-ignore`、`@ts-expect-error`；并确认 `pnpm-lock.yaml` 无变更
- [x] 3.4 运行 `openspec validate fix-dts-build-typecheck --strict` 与 `openspec validate --specs`，验证通过

## Workflow follow-up

- 通过审查链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）后合并、归档 change。
