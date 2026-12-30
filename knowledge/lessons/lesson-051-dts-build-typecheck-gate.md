---
title: DTS 构建失败多为未声明依赖的 ambient 模块增强；monorepo 根 typecheck 须先 build
topic: dts-build-typecheck
related_skills: [arch-guardian, code-reviewer]
gotcha: "core-types 等基础包若使用 `declare module 'fastify'` 等 ambient 模块增强却未声明对应依赖，tsup DTS 构建失败 → 无 `.d.ts` → 下游全部 TS7016 连锁退化为 any。基础类型包不得反向依赖框架类型；`FastifyRequest.user` 增强的唯一归属是 `@hon/edgeloop-shared-auth`。根 `tsc --noEmit` 在 pnpm monorepo 里是伪门禁（根 tsconfig 无 include、Node/浏览器 lib 混用），根 `typecheck` 必须 `pnpm build && pnpm -r --no-bail typecheck`——跨包类型来自各包 dist 的 `.d.ts`。"
date: 2026-12-30
updated: 2026-12-30
---

# DTS 构建失败多为未声明依赖的 ambient 模块增强；monorepo 根 typecheck 须先 build

- domain: `architecture`
- related: lesson-008（tsup DTS 需显式 types: ["node"]）、lesson-039（workspace 包漏声明依赖导致 typecheck 连锁失败）、lesson-028（修复后须重建 dist）

## 上下文

2026-12-30 排查「全量 `pnpm build` 5 个包 DTS 失败、`pnpm -r typecheck` 12 包报错、根 `pnpm typecheck` 1848 个伪错误」。表象是几十上百个类型错误，实际根因链只有三层。

## 问题

- `pnpm -r --no-bail build`：`@hon/edgeloop-types`（core-types）、`market-data`、`shared-auth`、`market-data-sync`、`strategy-runner` 全在 DTS 阶段失败。
- `pnpm -r --no-bail typecheck`：81 处 `TS7016: Could not find a declaration file for module '@hon/edgeloop-types'`，外加大量 TS7006/TS2339。
- 根 `pnpm typecheck`（裸 `tsc --noEmit`）：1848 个与代码无关的伪错误。

## 根因

1. **ambient 模块增强引入未声明依赖**：`src/shared/core-types/src/user.ts` 有 `import type { FastifyRequest }` + `declare module 'fastify'`，但 `@hon/edgeloop-types` 未声明 fastify 依赖 → TS2307 / TS2664 → DTS 构建失败 → 无 `.d.ts` → 所有消费方该模块塌成 `any`（TS7016 连锁）。`shared/auth/src/middleware.ts` 已有同名增强，所以 core-types 这份纯属重复且引入了反向耦合。
2. **跨包类型来自 dist**：workspace 包 `exports` 指向 `dist/*.d.ts`，DTS 缺失时 typecheck 必然失败；`typecheck` 与 `build` 有顺序依赖。
3. **`any` 掩盖真实错误**：DTS 就绪后，此前被 `any` 吞掉的真实类型错误才暴露（`scanner-service` 的 `performScanStreamed` 请求类型缺 `nameMap`、orchestrator 的 `deepEqualParams` 入参与断言、`SyncRecordManager` 当类型用、规则测试 mock 缺 `evaluateRule` 等）。
4. **根 `tsc --noEmit` 不适用 monorepo**：根 `tsconfig.json` 无 `include`（扫全仓库）且混用 Node/浏览器 lib，既不是任何包的真实编译选项，也无法覆盖各包独立 tsconfig。

## 解决方案

1. 把 `FastifyRequest.user` 模块增强的唯一归属移到 `@hon/edgeloop-shared-auth`（`middleware.ts`），删除 core-types 的 `import type { FastifyRequest }` 与 `declare module 'fastify'`。不要用「给 types 包加 fastify devDependency」绕过——基础类型包不应反向依赖框架类型，且 rollup-plugin-dts 对外部包的 ambient 增强未必产出到 `.d.ts`。
2. 根 `package.json`：`"typecheck": "pnpm build && pnpm -r --no-bail typecheck"`；每个包声明自己的 `"typecheck": "tsc --noEmit"`。开发迭代用 `pnpm --filter <pkg> typecheck`。
3. 跨包子路径导入走包 `exports`（`@hon/edgeloop-strategy-runner/lib`），不要 deep import `/dist/lib`（后者导致消费方 vitest 需要 alias 补丁）。
4. DTS 就绪后逐包 `typecheck` 收尾残留错误，禁止 `as any` / `@ts-ignore` 压制。

## 排查清单（DTS 构建失败的级联错误）

1. 先看 `pnpm build` 哪个包先失败在 DTS 阶段——那是根因，其余 TS7016 都是它的下游。
2. grep 失败包的源码是否有 `declare module '<外部包>'`（ambient 增强）而 `package.json` 未声明该依赖。
3. 确认该增强是否有唯一的合理归属包（共享层包），删掉多余副本而非给基础包加依赖。
4. 重建后 `grep "declare module 'fastify'" 归属包/dist/index.d.ts` 确认 d.ts 保留增强。
5. 根 `typecheck` 永远先 build；不要把根 `tsc --noEmit` 当门禁。

## 关联经验

- `lesson-008`：tsup DTS worker 不自动加载 `@types/node`
- `lesson-039`：workspace 包漏声明依赖 → TS2307/TS7006 连锁
- `lesson-028`：修复合并后必须重建 workspace 包的 `dist/`
