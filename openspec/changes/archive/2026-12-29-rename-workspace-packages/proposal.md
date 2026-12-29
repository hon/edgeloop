# Proposal

## Why

当前 workspace 内 17 个子包使用三段式包名 `@hon/edgeloop/<name>`，不符合 Node/npm 两段式 scoped 包名规范。pnpm 将其实体链接到嵌套的 `node_modules/@hon/edgeloop/<name>`，导致不同解析器行为不一致：`tsx`、esbuild/tsup 和 CJS 可以按目录解析，但 Node ESM、Vite/Vitest 会按 package name + subpath 解析并报 `ERR_UNSUPPORTED_DIR_IMPORT` 或 `Cannot find package`（例如 orchestrator 的 `admin.test.ts` 无法解析 `@hon/edgeloop/errors`）。仓库里已经出现多处 `resolve.alias` 临时规避，说明该命名问题正在持续制造测试与工具链摩擦；现在一次性改为合法包名，消除根因。

## What Changes

- **BREAKING（仅内部 workspace）**：将 17 个 workspace 子包的包名从 `@hon/edgeloop/<name>` 重命名为 `@hon/edgeloop-<name>`；已合法的 `@hon/edgeloop-types` 保持不变。
- 同步更新所有子包 `package.json` 的 `name`、`dependencies`/`devDependencies`，以及根 `package.json` 的 `--filter` 脚本（同时修正 `scanner:build` 指向 `@hon/edgeloop-service-scanner`）。
- 同步更新 TypeScript/TSX 源码 import、测试 `vi.mock`、`vite.config.ts`/`vitest.config.ts` 的 alias key、`ecosystem.config.js` 中过时的三段式说明。
- 重新生成 `pnpm-lock.yaml`，确保 pnpm 以正常的两段式 `@hon/edgeloop-*` 链接 workspace 包。
- 更新活跃文档与现行 spec 中的包名引用（`AGENTS.md`、`DESIGN.md`、各包 README、`openspec/specs/` 非归档文件、`knowledge/INDEX.md`）；不改写带日期的历史计划/设计文档与已归档 change。
- 保留/更新 Vitest 中指向源码的 alias（如 `shared-auth`、前端 `shared-ui`/`grid-engine`），并新增 orchestrator 对 `@hon/edgeloop-errors` 的源码 alias，确保无预构建产物时测试也能解析源码。

## Capabilities

### New Capabilities

- `global--workspace-package-naming`：规定 workspace 包名使用合法两段式 `@hon/edgeloop-<name>`，并保证内部依赖、import、测试/filter 配置与 Node ESM/Vitest 解析一致。

### Modified Capabilities

- `global--project-rename`：将包名规范、源码 import 与 npm scripts `--filter` 三项要求从旧的三段式 `@hon/edgeloop/<name>` 更新为两段式 `@hon/edgeloop-<name>`。

## Impact

- 18 个子包 `package.json`（17 个改名 + `@hon/edgeloop-types` 不变），以及根 `package.json`、`pnpm-lock.yaml`。
- `src/`、`scripts/`、`ecosystem.config.js`、Vite/Vitest 配置中的内部包引用（约 100 处代码/配置引用）。
- 活跃文档与 spec（README、AGENTS.md、DESIGN.md、`openspec/specs`、`knowledge/INDEX.md`）。
- 无对外发布的公共 API（所有 workspace 包均为 `private: true`）；不改动生产数据库、路由行为或构建产物结构。
- 非目标：不修复 `src/data-storage/sync-engine/src/sink/writer.ts:391` 的 DTS 构建错误，不处理 admin/scanner/strategy-runner 现有断言失败与无测试文件包问题，不批量改写历史文档/归档 change。
