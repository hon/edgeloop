# Proposal

## Why

全量 `pnpm build` 有 5 个包 DTS 构建失败（`@hon/edgeloop-types`、`market-data`、`shared-auth`、`market-data-sync`、`strategy-runner`），根因是 `@hon/edgeloop-types` 的 `user.ts` 依赖未声明的 `fastify` 类型，导致其 `.d.ts` 无法产出，下游全部退化为 `any`（TS7016 连锁）。同时根 `typecheck` 脚本是裸 `tsc --noEmit`，因根 `tsconfig.json` 无 `include` 且混合 Node/浏览器 lib，产生 1848 个伪错误，全量 `pnpm build` / `pnpm typecheck` 目前都跑不绿，CI 门禁无法建立。

## What Changes

- 把 Fastify `request.user` 模块增强的唯一归属从 `@hon/edgeloop-types` 迁到 `@hon/edgeloop-shared-auth`（后者已有同名声明），去掉 `core-types/src/user.ts` 对 `fastify` 的类型依赖，让 `@hon/edgeloop-types` DTS 可构建。
- 修复其余 DTS 构建失败：`sync-engine` 的 `writer.ts` `sql.json()` 参数类型、`strategy-runner` 上游 `.d.ts` 就绪后的残留类型问题。
- 修复各包 `typecheck` 残留：`shared/ui` 缺 DOM lib、`admin/web` tsconfig 的 `baseUrl` 弃用告警、`scanner` 的 `performScanStreamed` 缺少 `nameMap` 类型、`strategy-runner` 8 个规则测试的 `RuleContext` mock 缺 `evaluateRule`、orchestrator 的剩余类型错误。
- `sync-engine` 补 `typecheck` 脚本；根 `package.json` 的 `typecheck` 改为「先全量 build 再 `pnpm -r --no-bail typecheck`」，保证从干净工作区一次跑通。
- 验收：`pnpm build` 与 `pnpm typecheck` 均 0 错误退出；不使用 `as any` / `@ts-ignore` 压制错误。

## Capabilities

### New Capabilities

- `global--build-typecheck-gate`: 规定 workspace 全量构建（TypeScript 声明文件 DTS 构建）与逐包类型检查的门禁行为、根脚本入口及禁止项。

### Modified Capabilities

（无——行为面契约不变，`request.user` 的注入语义仍由 `shared--auth` 保证。）

## Impact

| 文件 | 变更类型 |
|------|---------|
| `src/shared/core-types/src/user.ts` | 删除 Fastify 模块增强与未使用的 `FastifyRequest` 导入 |
| `src/data-storage/sync-engine/src/sink/writer.ts` | `sql.json()` 参数类型修复 |
| `src/data-storage/sync-engine/package.json` | 新增 `typecheck` 脚本 |
| `src/shared/ui/tsconfig.json` | 补 DOM lib |
| `src/apps/admin/web/tsconfig.json` | 加 `ignoreDeprecations: "6.0"` |
| `src/services/scanner/server/scanner-service.ts` | `performScanStreamed` 请求类型补 `nameMap` |
| `src/strategy-signal/strategy-runner/src/rules/**/*.test.ts`（8 个） | 测试 mock 补齐 `evaluateRule` |
| `src/ai-orchestrator/server/src/**` | 剩余类型错误逐项修复（`routes/admin.ts`、`routes/auth.ts`、`routes/market.ts`、`auth/jwt.test.ts`、`routes/admin-records.test.ts`） |
| `src/apps/a-shares/server/src/index.ts`、`src/apps/crypto/server/src/index.ts` | 经 `@hon/edgeloop-strategy-runner/lib` 子路径导入（原 `/dist/lib` deep import） |
| `src/apps/crypto/server/vitest.config.ts` | 删除 `/dist/lib` 路径 alias（改子路径后可解析） |
| `src/apps/admin/web/src/components/sync/ExchangeDetail.test.tsx` | 删除未使用的 `userEvent` 导入（tsconfig 修复后暴露） |
| `src/strategy-signal/strategy-runner/src/rules/**/*.test.ts` | 测试内类型修正（`IndicatorResult`、`interval` branded 构造） |
| 根 `package.json` | `typecheck` 脚本改为先 build 再递归 typecheck |

无依赖变更（不新增 fastify/fastify 类型依赖）、无 lockfile 变更、无 API 变更。不在范围内：已有失败测试的运行时修复。
