# Design

## Context

见 `proposal.md - Why`。当前 17 个子包使用三段式 `@hon/edgeloop/<name>`，pnpm 将其链接为 `node_modules/@hon/edgeloop/<name>` 嵌套目录，Node ESM / Vite / Vitest 会按「包 `@hon/edgeloop` + 子路径 `<name>`」解析并失败。仓库现有 `resolve.alias` 与 `preserveSymlinks` 是针对该问题的局部 workaround；`ecosystem.config.js` 中 orchestrator 的注释也记录了三段式包名在 Node ESM 下不解析的现象。

## Goals / Non-Goals

- 目标：所有 workspace 包名合法化，内部依赖、源码 import、测试/构建配置、活跃文档与 spec 一致更新，`pnpm install` 后 Node ESM / Vitest 可正常解析。
- 非目标：不修复 `src/data-storage/sync-engine/src/sink/writer.ts:391` 的 DTS 构建错误（导致 `@hon/edgeloop-market-data-sync` 缺 `dist/index.d.ts`）；不处理 admin/scanner/strategy-runner 的既有断言失败与无测试文件的包；不改写历史计划/设计文档及已归档 change。

## Decisions

1. **命名方案：`@hon/edgeloop/<name>` → `@hon/edgeloop-<name>`**，`@hon/edgeloop-types` 保持不变。
   - 理由：`@hon/edgeloop-*` 是合法两段式 scoped 包名，符合 npm/Node 解析规则；延续现有 `@hon/edgeloop-types` 的命名风格，改动只是包名片段的分隔符替换，可脚本化且可验证。
   - 备选：改用新 scope（如 `@edgeloop/<name>`）——会改动所有 scope 引用且与既有 `@hon` 命名体系割裂，放弃。
2. **不改历史文档与归档**：只更新活跃源码、配置、包清单、活跃文档与 `openspec/specs/` 非归档文件；`docs/superpowers/` 带日期历史文档与 `openspec/changes/archive/` 保持原样，避免无意义 diff 与破坏历史记录。
   - 理由：历史文档是当时事实的存档；仓库规范只要求活跃文档同步。
3. **保留现有 alias，并补齐 orchestrator 的 `errors` alias**：将 `vite.config.ts`/`vitest.config.ts` 中现有 alias key 改为新包名；orchestrator vitest 新增 `@hon/edgeloop-errors` 指向 `src/shared/errors/src/index.ts`，与现有 `shared-auth` 源码 alias 保持一致，避免依赖预构建产物。
   - 理由：前端 `shared-ui`/`grid-engine` 的 alias 是 lesson-024 的既有约定；后端源码 alias 降低测试对 dist 产物的隐式依赖。合法包名本身已保证 Node ESM 解析，alias 不再是解析失败的根因修复手段。
4. **修正根 `package.json` 失效 filter**：`scanner:build` 当前指向不存在的 `@hon/edgeloop/scanner`，改为 `@hon/edgeloop-service-scanner`；其余 filter 按新包名映射。
5. **锁文件通过 `pnpm install` 重新生成**，不手改 `pnpm-lock.yaml`。
6. **`preserveSymlinks` 暂时保留**：本次不叠加解析行为变更；待改名落地并验证后可另案评估是否移除。

## Risks / Trade-offs

- [本地/CI `node_modules` 仍残留旧的 `@hon/edgeloop/` 嵌套链接] → 改名后执行 `pnpm install` 并运行 `pnpm install --frozen-lockfile` 验证；必要时删除 `node_modules/@hon/edgeloop` 残留。
- [遗漏源码/配置/文档中的旧包名导致运行或测试失败] → 用 grep 校验 `src`、`scripts`、`ecosystem.config.js`、`openspec/specs`（非归档）无 `@hon/edgeloop/`；运行受影响包的测试与构建。
- [全量测试仍有既有断言失败，干扰判断] → 只把包解析相关测试（如 orchestrator `admin.e2e.test.ts` / `admin.test.ts` 的加载）与解析验证命令作为本次验收依据；既有断言失败明确记录为范围外。
- [sync-engine DTS 错误导致 orchestrator 类型检查仍可能报 `TS7016`] → 明确记录为独立后续问题，不混入本 change。
- [文档 grep 误改历史文档] → 只按显式白名单更新活跃文档，历史目录不纳入替换。

## Migration Plan

1. 更新 17 个子包 `package.json` 的 `name`（`@hon/edgeloop-types` 不动）。
2. 更新所有子包 `package.json` 的内部依赖键、根 `package.json` filter、源码/测试/config/ecosystem 注释中的旧引用，并同步 alias key。
3. 执行 `pnpm install` 更新锁文件与 `node_modules` 布局。
4. 更新活跃文档与 `openspec/specs/` 内旧引用。
5. 验证：Node ESM import、`pnpm install --frozen-lockfile`、旧包名 grep = 0、受影响包测试/构建、`openspec validate`。
6. 回滚：本 change 仅涉及内部包名，回退提交并重新 `pnpm install` 即可恢复；无数据库或外部 API 变更。

## Open Questions

无。
