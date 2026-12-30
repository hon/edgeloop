# global--build-typecheck-gate Specification

## Purpose

规定 edgeloop workspace 的全量构建（含 TypeScript 声明文件 DTS）与逐包类型检查门禁，确保 `pnpm build` 与 `pnpm typecheck` 在干净工作区一次跑绿，且消费 workspace 包的代码获得真实类型而非隐式 `any`。

## Requirements

### Requirement: 全量构建 SHALL 产出全部 DTS

`pnpm build` 递归构建所有可构建 workspace 包（含 JS 与 `.d.ts`），SHALL 以 exit code 0 结束，且不出现 DTS 构建失败。

#### Scenario: 全量构建通过

- **WHEN** 在仓库根目录执行 `pnpm build`
- **THEN** 命令以 exit code 0 结束
- **AND** `@hon/edgeloop-types`、`@hon/edgeloop-market-data`、`@hon/edgeloop-shared-auth`、`@hon/edgeloop-market-data-sync`、`@hon/edgeloop-strategy-runner` 的 `dist/` 下 SHALL 存在 `.d.ts` 文件

#### Scenario: 消费方获得真实类型

- **WHEN** 某个包 import `@hon/edgeloop-types` 或 `@hon/edgeloop-shared-auth` 并运行其 typecheck
- **THEN** SHALL NOT 出现 `TS7016`（Could not find a declaration file）

### Requirement: 根 typecheck 门禁 SHALL 覆盖所有包

根 `package.json` 的 `typecheck` 脚本 SHALL 先完成全量构建（保证跨包类型来自刚生成的 `.d.ts`），再对每个带 `typecheck` 脚本的 workspace 包执行 `tsc --noEmit`；命令 SHALL 以 exit code 0 结束。

#### Scenario: 根 typecheck 通过

- **WHEN** 在仓库根目录执行 `pnpm typecheck`
- **THEN** 命令以 exit code 0 结束，无 `error TS` 输出

#### Scenario: 所有包可被类型检查

- **WHEN** 遍历 `src/**/package.json`
- **THEN** 每个含 `build` 或源码的 workspace 包 SHALL 声明 `typecheck` 脚本

### Requirement: 类型错误 SHALL 被真实修复而非压制

修复类型错误 SHALL NOT 使用 `as any`、`@ts-ignore`、`@ts-expect-error` 或删除校验来消除；应修正类型定义、tsconfig 或代码边界转换。

#### Scenario: 新增代码不压制类型错误

- **WHEN** 检查本次变更的 diff
- **THEN** SHALL NOT 新增 `as any`、`@ts-ignore`、`@ts-expect-error`

### Requirement: `@hon/edgeloop-types` SHALL 不依赖 Fastify 类型

`@hon/edgeloop-types` 的源码与构建产物 SHALL NOT 引用 `fastify` 模块；`FastifyRequest.user` 的模块增强 SHALL 由 `@hon/edgeloop-shared-auth` 单点提供，且依赖它的消费方（orchestrator、trading）SHALL 看到 `request.user` 的强类型。

#### Scenario: types 包独立可构建

- **WHEN** 在 `src/shared/core-types` 执行 typecheck 或 build
- **THEN** 不以 `Cannot find module 'fastify'` 或 `Invalid module name in augmentation` 失败

#### Scenario: 消费方看到 request.user

- **WHEN** `services/trading` 或 `ai-orchestrator` 对 `FastifyRequest` 读取 `request.user`
- **THEN** typecheck SHALL 通过，不报 `TS2339: Property 'user' does not exist`
